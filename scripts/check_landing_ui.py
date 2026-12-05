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
            auth_mode, authenticated, session_error = 'accounts', False, False
            allow_workspace, login_behavior, pending_login = False, 'error', []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda request: requests.append(request.url))

            # Model discovery is allowed only after an explicit workspace action.
            # Authentication fixtures never contact a real account service.
            def api(route):
                path = route.request.url.removeprefix(origin)
                calls.append(path)
                if path == '/api/auth/session':
                    if session_error:
                        route.fulfill(status=503, json={'error': 'Synthetic account service interruption.'})
                    else:
                        route.fulfill(json={'authMode': auth_mode, 'authenticated': authenticated,
                            'registrationOpen': registration_open, 'token': 'landing-test-csrf',
                            'user': {'username': 'fictional.analyst', 'displayName': 'Fictional Analyst'} if authenticated and auth_mode == 'accounts' else None})
                elif path == '/api/auth/login':
                    assert route.request.headers.get('x-dashboard-token') == 'landing-test-csrf'
                    if login_behavior == 'hold':
                        pending_login.append(route)
                    else:
                        route.fulfill(status=401, json={'error': 'Username or password is incorrect.'})
                elif allow_workspace and path == '/api/models':
                    route.fulfill(json={'models': [], 'options': [], 'hosted': False})
                elif allow_workspace and path == '/api/session':
                    route.fulfill(json={'token': 'landing-test-csrf', 'hosted': False})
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
                        introCenter: (() => { const r = document.querySelector('.lpHeroCopy').getBoundingClientRect(); return r.top + r.height / 2; })(),
                        previewCenter: (() => { const r = document.querySelector('.lpPreviewWrap').getBoundingClientRect(); return r.top + r.height / 2; })(),
                        preview: document.querySelector('.lpPreviewWrap').getBoundingClientRect().top,
                    })''')
                    assert 16 <= layout['previewCenter'] - layout['introCenter'] <= 64, layout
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
            expect(page.locator('#landing-title')).to_be_visible()
            expect(page.locator('.lpAccountDialog')).to_be_visible()
            assert calls == ['/api/auth/session']
            assert page.locator('#dashboardMain').count() == 0
            page.keyboard.press('Escape')
            expect(page.locator('.lpAccountDialog')).to_have_count(0)
            expect(page.locator('.lpHeader .lpButtonSmall')).to_be_focused()
            expect(page.locator('#landing-title')).to_be_visible()
            assert 'workspaceMode' not in page.locator('body').get_attribute('class')
            page.locator('.lpSignIn').click()
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            page.locator('.authTabs').get_by_role('button', name='Create account', exact=True).click()
            expect(page.locator('#authTitle')).to_have_text('Create your account')
            page.locator('.authTabs').get_by_role('button', name='Sign in', exact=True).click()
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            for _ in range(10):
                page.keyboard.press('Tab')
                assert page.locator('.lpAccountDialog').evaluate('el => el.contains(document.activeElement)')
            page.locator('#authUsername').fill('fictional.analyst')
            page.locator('#authPassword').fill('fictional-login-password')
            page.locator('#authSubmit').click()
            expect(page.get_by_role('alert')).to_have_text('Username or password is incorrect.')
            expect(page.locator('.lpAccountDialog')).to_be_visible()
            page.go_back()
            expect(page.locator('.lpAccountDialog')).to_have_count(0)
            expect(page.locator('#landing-title')).to_be_visible()

            # Closing during a pending login must suppress its late redirect.
            login_behavior = 'hold'
            page.locator('.lpSignIn').click()
            page.locator('#authUsername').fill('fictional.analyst')
            page.locator('#authPassword').fill('fictional-login-password')
            with page.expect_request('**/api/auth/login'):
                page.locator('#authSubmit').click()
            expect(page.locator('#authSubmit')).to_be_disabled()
            page.keyboard.press('Escape')
            expect(page.locator('.lpAccountDialog')).to_have_count(0)
            assert len(pending_login) == 1
            pending_login.pop().fulfill(json={'ok': True})
            page.wait_for_load_state('networkidle')
            assert page.locator('#dashboardMain').count() == 0
            expect(page).to_have_url(origin + '/#home')

            registration_open = False
            page.locator('.lpHeader .lpButtonSmall').click()
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            assert page.get_by_role('button', name='Create account', exact=True).count() == 0
            page.mouse.click(2, 2)
            expect(page.locator('.lpAccountDialog')).to_have_count(0)
            session_error = True
            page.locator('.lpSignIn').click()
            expect(page.get_by_role('alert')).to_have_text('Synthetic account service interruption.')
            session_error = False
            page.get_by_role('button', name='Try again', exact=True).click()
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            page.locator('.lpAccountClose').click()
            expect(page.locator('.lpAccountDialog')).to_have_count(0)

            # Direct account URLs keep the landing page and close to a safe home URL.
            page.goto(origin + '/#sign-in')
            expect(page.locator('#authTitle')).to_have_text('Welcome back')
            page.keyboard.press('Escape')
            expect(page).to_have_url(origin + '/#home')
            expect(page.locator('.lpAccountDialog')).to_have_count(0)

            authenticated = True
            page.locator('.lpSignIn').click()
            expect(page.locator('.lpAccountReady')).to_contain_text('Fictional Analyst')
            assert page.locator('#dashboardMain').count() == 0
            page.locator('.lpAccountClose').click()
            expect(page.locator('.lpAccountDialog')).to_have_count(0)
            auth_mode = 'local'
            page.locator('.lpSignIn').click()
            expect(page.locator('#authTitle')).to_have_text('Your local workspace')
            assert page.locator('#authForm').count() == 0
            assert not any(path in ('/api/models', '/api/session') for path in calls)
            allow_workspace = True
            page.locator('#openWorkspace').click()
            expect(page.locator('#inspectButton')).to_be_visible()
            expect(page.locator('.lpAccountDialog')).to_have_count(0)
            auth_mode, authenticated = 'accounts', False
            page.goto(origin + '/#detailed-dashboard')
            page.reload()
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
                  'FAQs; embedded sign-in/registration, CSRF/errors/late response, modal focus/close, '
                  'local/authenticated entry, and deep-link auth gates.')
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
