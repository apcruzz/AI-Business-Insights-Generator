"""Check the built product page in Chrome, without external services or credentials.

Run npm run build, then .venv/bin/python -m scripts.check_landing_ui.
Requires test-only Playwright. Screenshots are written outside the repository.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import threading

from playwright.sync_api import sync_playwright, expect


def check_replay(page, graphic_selector, animated_selector):
    """A graphic finishes once, leaves the viewport, then starts a fresh animation."""
    graphic = page.locator(graphic_selector)
    graphic.scroll_into_view_if_needed()
    expect(graphic).to_have_attribute('data-replay', 'visible')
    animated = graphic.locator(animated_selector).first
    assert animated.evaluate('el => getComputedStyle(el).animationIterationCount') == '1'
    page.wait_for_function('(selector) => document.querySelector(selector).getAnimations().every(a => a.playState === "finished")',
                           arg=f'{graphic_selector} {animated_selector}')
    animated.evaluate('el => { el.previousAnimation = el.getAnimations()[0]; }')
    page.locator('.lpFooter').scroll_into_view_if_needed()
    expect(graphic).to_have_attribute('data-replay', 'idle')
    assert animated.evaluate('el => el.getAnimations().length') == 0
    graphic.scroll_into_view_if_needed()
    expect(graphic).to_have_attribute('data-replay', 'visible')
    assert animated.evaluate('el => el.getAnimations()[0] !== el.previousAnimation')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--browser', default=shutil.which('chromium') or shutil.which('google-chrome')
                        or '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    assert (root / 'dist/index.html').exists(), 'Run npm run build first.'

    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(root / 'dist')))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=args.browser, headless=True)
            page = browser.new_page(viewport={'width': 1440, 'height': 1000})
            errors, requests, calls = [], [], []
            registration_open = True
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda request: requests.append(request.url))

            # Only account discovery is permitted when the visitor explicitly enters.
            # Any model, dataset, or localhost request is a regression in this public preview.
            def api(route):
                path = route.request.url.removeprefix(origin)
                calls.append(path)
                if path == '/api/auth/session':
                    route.fulfill(json={'authMode': 'accounts', 'authenticated': False,
                                        'registrationOpen': registration_open})
                else:
                    errors.append('Unexpected API request: ' + path)
                    route.fulfill(status=503, json={'error': 'Unexpected test request.'})

            page.route('**/api/**', api)
            page.goto(origin)
            expect(page.locator('#landing-title')).to_be_visible()
            assert page.locator('#dashboardMain').count() == 0
            assert not calls, 'The landing page must not discover accounts or models.'
            expect(page.locator('.lpDemoMetrics')).to_contain_text('$28,420')
            page.get_by_role('button', name='Retail', exact=True).click()
            expect(page.locator('.lpDemoMetrics')).to_contain_text('$36,480')
            expect(page.locator('.lpMixLegend')).to_contain_text('Apparel')
            page.get_by_role('button', name='Salon', exact=True).click()
            expect(page.locator('.lpDemoMetrics')).to_contain_text('54.6%')
            page.get_by_role('button', name='Café', exact=True).click()
            page.get_by_role('button', name='3 months', exact=True).click()
            expect(page.locator('.lpSalesChart')).to_have_attribute('aria-label',
                'Café fictional monthly net sales: Apr $21,200, May $24,600, Jun $28,420')
            expect(page.locator('.lpChartExplore button')).to_have_count(3)
            may = page.get_by_role('button', name='May: $24,600', exact=True)
            may.focus()
            may.press('Enter')
            expect(may).to_have_attribute('aria-pressed', 'true')
            expect(page.locator('.lpChartSelection')).to_contain_text('$24,600')
            page.get_by_role('button', name='6 months', exact=True).click()
            expect(page.locator('.lpChartExplore button')).to_have_count(6)
            page.get_by_role('button', name='Gemini', exact=True).click()
            expect(page.locator('.lpProviderNotice')).to_contain_text('shared with Google')
            page.get_by_role('button', name='Groq', exact=True).click()
            expect(page.locator('.lpProviderNotice')).to_contain_text('shared with Groq')
            page.get_by_role('button', name='Local Llama', exact=True).click()
            expect(page.locator('.lpProviderNotice')).to_contain_text('backend still processes')
            assert not calls
            assert all(url.startswith(origin) for url in requests), 'Preview must not contact third parties or Ollama.'

            assert page.locator('.lpMotionButton').count() == 0
            check_replay(page, '.lpSalesChart', '.lpChartLine')
            check_replay(page, '.lpFlowGraphic', '.lpFlowBars i')
            # Refreshing also creates a new short animation without a manual control.
            page.locator('.lpSalesChart').scroll_into_view_if_needed()
            page.reload()
            expect(page.locator('.lpSalesChart')).to_have_attribute('data-replay', 'visible')
            assert page.locator('.lpChartLine').evaluate('el => el.getAnimations().length') == 1
            # Native disclosure works with a keyboard and displays the actual hosting limits.
            summary = page.locator('.lpFAQs summary').first
            summary.focus()
            summary.press('Enter')
            expect(page.locator('.lpFAQs details').first).to_have_attribute('open', '')
            expect(page.locator('.lpFAQs details > p').first).to_contain_text('2 MB, 10,000 rows, and 60 columns')

            for width, height in [(1512, 860), (1440, 1000), (1024, 768), (768, 1024), (390, 844), (320, 640)]:
                page.set_viewport_size({'width': width, 'height': height})
                page.evaluate('window.scrollTo(0,0)')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, 'horizontal overflow')
                assert page.locator('.lpHeroDescription').evaluate('el => parseFloat(getComputedStyle(el).fontSize)') >= 16
                assert page.locator('.lpMotionButton').count() == 0
                if width > 1000:
                    layout = page.evaluate('''() => ({
                        header: document.querySelector('.lpHeader').getBoundingClientRect().bottom,
                        intro: document.querySelector('.lpHeroCopy .lpEyebrow').getBoundingClientRect().top,
                        preview: document.querySelector('.lpPreviewWrap').getBoundingClientRect().top,
                    })''')
                    assert layout['intro'] - layout['header'] <= 80, layout
                    assert layout['preview'] - layout['header'] <= 48, layout
                if width <= 1000:
                    toggle = page.locator('.lpMenuButton')
                    toggle.click()
                    expect(toggle).to_have_attribute('aria-expanded', 'true')
                    toggle.press('Escape')
                    expect(toggle).to_have_attribute('aria-expanded', 'false')
                    expect(toggle).to_be_focused()
                    toggle.click()
                    page.locator('.lpNavigation a[href="#faq"]').click()
                    expect(page).to_have_url(origin + '/#faq')
                    expect(toggle).to_have_attribute('aria-expanded', 'false')
                    expect(page.locator('#lp-faq-title')).to_be_in_viewport()
                    page.locator('.lpHeader .lpBrand').click()
                    expect(page).to_have_url(origin + '/#home')
                page.screenshot(path=f'/tmp/landing-ui-{width}.png')
            page.set_viewport_size({'width': 1440, 'height': 1000})
            page.screenshot(path='/tmp/landing-ui-full.png', full_page=True)
            page.locator('.lpSkipLink').focus()
            page.locator('.lpSkipLink').press('Enter')
            expect(page.locator('#landing-content')).to_be_focused()
            assert page.locator('#dashboardMain').count() == 0
            assert not calls

            # CTA intent selects the correct existing form, never the private dashboard.
            page.locator('.lpHeader .lpButtonSmall').click()
            expect(page.locator('#authTitle')).to_have_text('Create your account')
            assert calls == ['/api/auth/session']
            assert page.locator('#dashboardMain').count() == 0
            page.locator('.authHomeLink').click()
            expect(page.locator('#landing-title')).to_be_visible()
            assert 'workspaceMode' not in page.locator('body').get_attribute('class')
            page.locator('.lpSignIn').click()
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            page.go_back()
            expect(page.locator('#landing-title')).to_be_visible()
            registration_open = False
            page.locator('.lpHeader .lpButtonSmall').click()
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            assert page.get_by_role('button', name='Create account', exact=True).count() == 0
            page.goto(origin + '/#detailed-dashboard')
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            assert page.locator('#dashboardMain').count() == 0
            # A new visitor's reduced-motion setting also suppresses decorative animation.
            reduced = browser.new_page(reduced_motion='reduce', viewport={'width': 390, 'height': 844})
            reduced.goto(origin + '/#how-it-works')
            reduced.locator('.lpFlowGraphic').scroll_into_view_if_needed()
            expect(reduced.locator('.lpFlowGraphic')).to_have_attribute('data-replay', 'idle')
            assert reduced.locator('.lpFlowBars i').first.evaluate('el => getComputedStyle(el).animationName') == 'none'
            reduced.emulate_media(reduced_motion='no-preference')
            expect(reduced.locator('.lpFlowGraphic')).to_have_attribute('data-replay', 'visible')
            assert reduced.locator('.lpFlowBars i').first.evaluate('el => getComputedStyle(el).animationName') == 'lp-bar'
            assert not errors, errors
            browser.close()
            print('PASS: fictional interactive preview; no implicit API/local AI calls; responsive layouts; '
                  'compact hero/header; viewport animation replay/refresh/reduced motion; keyboard controls; '
                  'FAQs; registration/sign-in/deep-link auth gates.')
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
