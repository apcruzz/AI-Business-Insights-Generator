import {useEffect, useId, useRef, useState} from "react";
import {BUSINESSES, CHARTS} from "./business-config.js";
import {AccountAccess} from "./AccountAccess.jsx";
import "./landing.css";

// These small, static fixtures power the public preview only. They never enter
// the real workspace, session storage, an upload route, or an AI provider.
const previews = {
  cafe: {label: "Café", subtitle: "The Daily Grind", sales: [14200, 17450, 16800, 21200, 24600, 28420], margin: 32.4, orders: 1842,
    products: [["Coffee & espresso", 42], ["Cold drinks", 27], ["Pastries", 19], ["Other", 12]],
    takeaway: "Coffee & espresso leads your sales mix. Review product costs before planning your next promotion."},
  retail: {label: "Retail", subtitle: "Northline Store", sales: [21800, 25400, 23700, 31200, 29800, 36480], margin: 38.2, orders: 1260,
    products: [["Apparel", 46], ["Accessories", 25], ["Footwear", 18], ["Other", 11]],
    takeaway: "Apparel is your largest sales category. Compare its margins with accessories before changing the product mix."},
  salon: {label: "Salon", subtitle: "Studio & Co.", sales: [12400, 14200, 13800, 17600, 16400, 19260], margin: 54.6, orders: 428,
    products: [["Hair services", 52], ["Color treatments", 28], ["Styling", 14], ["Other", 6]],
    takeaway: "Hair services leads recorded revenue. Review appointment demand and staff availability together."},
};
const dollars = value => new Intl.NumberFormat("en-US", {style: "currency", currency: "USD", maximumFractionDigits: 0}).format(value);
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

function useReplayOnView(contentKey = "") {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let observer;
    const observe = () => {
      observer?.disconnect();
      element.dataset.replay = "idle";
      if (preference.matches) return;
      // Finished graphics stay still. Leaving the viewport removes the animation
      // so each return starts a fresh, short sequence without changing any data.
      if (!("IntersectionObserver" in window)) {
        element.dataset.replay = "visible";
        return;
      }
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          element.dataset.replay = entry.isIntersecting && entry.intersectionRatio >= .15 ? "visible" : "idle";
        }
      }, {threshold: [0, .15], rootMargin: "-80px 0px 0px 0px"});
      observer.observe(element);
    };
    observe();
    preference.addEventListener("change", observe);
    return () => { observer?.disconnect(); preference.removeEventListener("change", observe); };
  }, [contentKey]);
  return ref;
}

function Icon({name, size = 20, ...props}) {
  const paths = {
    chart: <><path d="M4 20V11m6 9V4m6 16v-7m5 7H2" /></>,
    sparkle: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" /><path d="m20 2 .6 1.4L22 4l-1.4.6L20 6l-.6-1.4L18 4l1.4-.6L20 2Z" /></>,
    file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" /><path d="M14 3v6h6M8 13h8m-8 4h5" /></>,
    table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M10 10v10" /></>,
    shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5" /></>,
    sliders: <><path d="M4 6h16M4 12h16M4 18h16" /><rect x="7" y="4" width="3" height="4" rx="1" /><rect x="15" y="10" width="3" height="4" rx="1" /><rect x="8" y="16" width="3" height="4" rx="1" /></>,
    chat: <><path d="M20 11.5a8 8 0 0 1-8 8H5l-3 2v-10a9 9 0 0 1 18 0Z" /><path d="M7 10h9m-9 4h6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 11h18" /></>,
    coffee: <><path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm12 1h2a3 3 0 0 1 0 6h-2M7 3v2m4-2v2" /></>,
    bag: <><path d="M5 8h14l1 13H4L5 8Z" /><path d="M8 9V6a4 4 0 0 1 8 0v3" /></>,
    people: <><circle cx="9" cy="8" r="3" /><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v3" /></>,
    dollar: <><circle cx="12" cy="12" r="9" /><path d="M15 8H10a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H9m3-10v12" /></>,
    percent: <><path d="m6 18 12-12" /><circle cx="7" cy="7" r="2" /><circle cx="17" cy="17" r="2" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.chart}</svg>;
}

function Brand({footer = false}) {
  return <a className={`lpBrand${footer ? " lpBrandFooter" : ""}`} href="#home" aria-label="ABI — AI Business Insights home">
    <span className="lpBrandMark" aria-hidden="true"><i /><i /><i /></span>
    <span><strong className="lpBrandName">ABI<span className="lpBrandPeriod">.</span></strong><span className="lpBrandSecond">AI Business Insights</span></span>
  </a>;
}

function DashboardPreview() {
  const [industry, setIndustry] = useState("cafe");
  const [period, setPeriod] = useState(6);
  const [active, setActive] = useState(null);
  const chartMotion = useReplayOnView(`${industry}-${period}`);
  const id = useId().replaceAll(":", "");
  const preview = previews[industry], start = 6 - period;
  const values = preview.sales.slice(start), labels = months.slice(start);
  const total = preview.sales.at(-1), previous = preview.sales.at(-2);
  const change = ((total / previous - 1) * 100).toFixed(1);
  const ceiling = Math.ceil(Math.max(...values) / 10000) * 10000;
  const points = values.map((value, i) => [48 + i * (500 / (values.length - 1)), 194 - value / ceiling * 158]);
  const path = points.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  const selected = active === null ? values.length - 1 : Math.min(active, values.length - 1);
  return <div className="lpPreviewWrap" id="product">
    <div className="lpPreviewControls">
      <span className="lpPreviewLabel"><span className="lpTinyDiamond" />INTERACTIVE PRODUCT PREVIEW</span>
      <div className="lpIndustrySwitch" role="group" aria-label="Preview business type">
        {Object.entries(previews).map(([key, value]) => <button key={key} type="button" aria-pressed={industry === key} onClick={() => {setIndustry(key); setActive(null);}}>{value.label}</button>)}
      </div>
    </div>
    <div className="lpDashboard" aria-label="Interactive dashboard with fictional business data">
      <div className="lpDemoSidebar" aria-hidden="true"><span className="lpMiniBrand"><i /><i /><i /></span><span className="lpMiniNavActive"><Icon name="grid" size={17} /></span><Icon name="chart" size={17} /><Icon name="chat" size={17} /><span className="lpSidebarBottom"><Icon name="sliders" size={17} /></span></div>
      <div className="lpDemoContent">
        <div className="lpDemoHeader"><div><span className="lpDemoBusiness">{preview.subtitle} · fictional business</span><h3>Business overview</h3></div><span className="lpDemoDate"><Icon name="calendar" size={14} />{period === 3 ? "Apr – Jun" : "Jan – Jun"}<span>2026</span></span></div>
        <div className="lpDemoMetrics" aria-live="polite" aria-atomic="true">
          <div className="lpDemoMetric"><span className="lpMetricLabel"><i><Icon name="dollar" size={15} /></i>June net sales</span><strong>{dollars(total)}</strong><span className="lpMetricFoot"><b>+{change}%</b> vs. May</span></div>
          <div className="lpDemoMetric"><span className="lpMetricLabel"><i><Icon name="percent" size={15} /></i>Gross margin</span><strong>{preview.margin}%</strong><span className="lpMetricFoot">Based on product costs</span></div>
          <div className="lpDemoMetric"><span className="lpMetricLabel"><i><Icon name="bag" size={15} /></i>Matching orders</span><strong>{preview.orders.toLocaleString()}</strong><span className="lpMetricFoot">Distinct recorded orders</span></div>
        </div>
        <div className="lpDemoChart">
          <div className="lpDemoChartHeading"><div><h4>Sales performance</h4><span>Every data point has a story.</span></div><div className="lpPeriod" role="group" aria-label="Preview chart period">{[6, 3].map(value => <button key={value} type="button" aria-pressed={period === value} onClick={() => {setPeriod(value); setActive(null);}}>{value} months</button>)}</div></div>
          <p className="lpChartSelection" aria-live="polite">{labels[selected]} <strong>{dollars(values[selected])}</strong></p>
          <svg className="lpSalesChart" ref={chartMotion} data-replay="idle" viewBox="0 0 580 232" role="img" aria-label={`${preview.label} fictional monthly net sales: ${values.map((v, i) => `${labels[i]} ${dollars(v)}`).join(", ")}`} key={`${industry}-${period}`}>
            <defs><linearGradient id={`lpArea-${id}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#6477f3" stopOpacity=".22" /><stop offset="1" stopColor="#6477f3" stopOpacity=".015" /></linearGradient></defs>
            {[0, 1, 2, 3, 4].map(i => <g key={i}><line x1="48" y1={36 + i * 39.5} x2="548" y2={36 + i * 39.5} stroke="#dce1ed" strokeDasharray="4 5" /><text className="lpChartAxis" x="35" y={40 + i * 39.5} textAnchor="end" fill="#5c6882" fontSize="16">{Math.round(ceiling * (1 - i / 4) / 1000)}k</text></g>)}
            <path d={`${path} L548,194 L48,194 Z`} fill={`url(#lpArea-${id})`} className="lpChartArea" />
            <path d={path} fill="none" stroke="#6676ee" strokeWidth="3" strokeLinejoin="round" className="lpChartLine" pathLength="1" />
            <line x1={points[selected][0]} y1="28" x2={points[selected][0]} y2="194" stroke="#b9c2f5" strokeDasharray="4 4" />
            {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === selected ? 6 : 3.5} fill={i === selected ? "#5366e6" : "white"} stroke={i === selected ? "white" : "#6676ee"} strokeWidth={i === selected ? 3 : 2} />)}
            <g className="lpChartTooltip" transform={`translate(${Math.min(444, Math.max(50, points[selected][0] - 52))},${Math.max(0, points[selected][1] - 42)})`}><rect width="104" height="32" rx="7" fill="#202a49" /><text x="52" y="21" textAnchor="middle" fontSize="16" fill="white">{dollars(values[selected])}</text></g>
          </svg>
          <div className="lpChartExplore" role="group" aria-label="Explore monthly preview values">{labels.map((month, index) => <button type="button" key={month} aria-pressed={selected === index} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onClick={() => setActive(index)} aria-label={`${month}: ${dollars(values[index])}`}>{month}</button>)}</div>
        </div>
        <div className="lpDemoBottom"><div className="lpProductMix"><h4>Sales mix</h4><div className="lpMixTrack" aria-hidden="true">{preview.products.map(([label, value], i) => <span key={label} style={{width: `${value}%`, "--segment": i}} />)}</div><div className="lpMixLegend">{preview.products.slice(0, 3).map(([label, value], i) => <span key={label}><i style={{"--segment": i}} />{label}<b>{value}%</b></span>)}</div></div><div className="lpDemoInsight"><span><Icon name="sparkle" size={16} />A little perspective</span><p>{preview.takeaway}</p></div></div>
      </div>
    </div>
    <div className="lpPreviewCaption"><span>Fictional data. Real possibilities.</span><span><Icon name="sliders" size={14} />Try a business, period, or month</span></div>
  </div>;
}

function WorkflowGraphic() {
  const motion = useReplayOnView();
  return <div className="lpFlowGraphic" ref={motion} data-replay="idle" aria-hidden="true">
    <div className="lpFlowLines"><span /><span /><span /></div>
    <div className="lpFlowNode lpFlowFile"><Icon name="file" size={26} /><span>YOUR DATA</span><b>monthly_sales.csv</b><div className="lpSheetRows"><i /><i /><i /><i /></div><small>CSV · XLSX · XLS</small></div>
    <div className="lpFlowNode lpFlowProcess"><div className="lpProcessOrb"><span className="lpProcessHalo" /><Icon name="sparkle" size={48} /></div><b>A clearer picture</b><small>Map. Calculate. Explore.</small></div>
    <div className="lpFlowNode lpFlowResult"><Icon name="chart" size={26} /><span>YOUR PERSPECTIVE</span><div className="lpFlowBars">{[42, 64, 51, 83, 70, 94].map((height, i) => <i key={i} style={{"--bar-height": `${height}%`, "--bar-delay": `${i * .12}s`}} />)}</div><small>Insights grounded in your data</small></div>
  </div>;
}

const providerCopy = {
  Gemini: "Cloud AI with Google Gemini. Your question and relevant data context are shared with Google.",
  Groq: "Cloud AI through Groq. Your question and relevant data context are shared with Groq.",
  "Local Llama": "AI inference on your computer through Ollama. The website’s backend still processes uploads and SQL calculations.",
};

function AssistantPreview() {
  const [provider, setProvider] = useState("Local Llama");
  return <div className="lpAssistantExample">
    <div className="lpExampleHeader"><span className="lpIconTile"><Icon name="sparkle" /></span><div><h3>Meet your business assistant.</h3><p>A conversation with context.</p></div><span className="lpExampleBadge">Preview</span></div>
    <div className="lpProviderTabs" role="group" aria-label="Learn about AI providers">{Object.keys(providerCopy).map(name => <button key={name} type="button" aria-pressed={provider === name} onClick={() => setProvider(name)}>{name}</button>)}</div>
    <p className="lpProviderNotice" aria-live="polite">{providerCopy[provider]}</p>
    <div className="lpExampleMessages"><p className="lpUserMessage">Which products should I focus on?</p><div className="lpAssistantMessage"><span><Icon name="sparkle" size={15} />Business assistant</span><p>Coffee & espresso makes up <strong>42% of this example’s sales</strong>. Start by reviewing its product costs and margins before testing a promotion.</p><div className="lpEvidence"><Icon name="table" size={15} /><span>Supporting calculations included</span><Icon name="check" size={14} /></div></div></div>
    <div className="lpExampleInput"><span>Ask a better question. Find a clearer direction.</span><Icon name="chat" size={18} /></div>
    <p className="lpExampleFootnote">Illustrative conversation. These controls do not send an AI request.</p>
  </div>;
}

const faqs = [
  ["What can I upload?", "Upload CSV, XLSX, or XLS sales data, then confirm the suggested column mappings. The hosted app supports files up to 2 MB, 10,000 rows, and 60 columns. You can also begin with an included fictional sample."],
  ["Do I need an AI subscription to use the dashboard?", "No AI model is required for charts, KPIs, filters, or Calculated answers. Gemini and Groq are optional cloud integrations using backend API keys, and their provider account limits apply. You can also explicitly connect a downloaded local model through Ollama."],
  ["Can I use Llama on my own computer?", "Yes. Install Ollama and a compatible model, allow the website’s exact origin locally, then use Connect Local Ollama in AI settings. Your browser performs local inference; uploads and SQL calculations still run through the website’s backend."],
  ["What happens to my uploaded data?", "Datasets and AI conversations are temporary. Refresh can recover a workspace while its session-owned server cache is available, but expiry, eviction, or a server restart can require another upload. Keep your original file. Accounts are stored separately in PostgreSQL."],
];

function LandingAccountDialog({intent, onClose}) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current, trigger = document.activeElement;
    element.showModal();
    document.body.classList.add("landingAccountOpen");
    return () => {
      element.close();
      document.body.classList.remove("landingAccountOpen");
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll: true});
    };
  }, []);
  const enterAfterSignIn = () => {
    // Revalidate the newly issued HttpOnly session before mounting private data.
    window.location.replace("#business-overview");
    window.location.reload();
  };
  const keepFocusInPanel = event => {
    if (event.key !== "Tab") return;
    const controls = [...dialog.current.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
      .filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  return <dialog ref={dialog} className="lpAccountDialog" aria-labelledby="authTitle"
    onKeyDown={keepFocusInPanel}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target !== dialog.current) return;
      const bounds = dialog.current.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}>
    <button className="lpAccountClose" type="button" aria-label="Close account panel" onClick={onClose}><Icon name="close" /></button>
    <AccountAccess embedded intent={intent} onSignedIn={enterAfterSignIn}>
      {({user, authMode}) => <section className="authCard lpAccountReady">
        <span className="lpIconTile"><Icon name="lock" /></span>
        <h2 id="authTitle">{authMode === "local" ? "Your local workspace" : "Welcome back"}</h2>
        <p>{authMode === "local" ? "You’re running locally, so no account is needed. Sign in and account creation are available on the hosted website." : user ? `You’re signed in as ${user.displayName || user.username}.` : "Your team demo access is active."}</p>
        <a className="lpButton" id="openWorkspace" href="#business-overview">{authMode === "local" ? "Open local workspace" : "Continue to dashboard"}</a>
      </section>}
    </AccountAccess>
  </dialog>;
}

export function LandingPage({accountIntent = null}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const previousLandingHash = useRef(accountIntent ? "#home" : window.location.hash || "#home");
  const heroMotion = useReplayOnView();
  const closingMotion = useReplayOnView();
  const menuButton = useRef(null);
  useEffect(() => { if (!accountIntent) previousLandingHash.current = window.location.hash || "#home"; }, [accountIntent]);
  // Close only to a known product route, including when opening a direct account URL.
  const closeAccount = () => window.location.replace(previousLandingHash.current);
  useEffect(() => {
    document.title = "ABI — AI Business Insights";
    document.body.classList.add("landingMode");
    const followAnchor = () => {
      setMenuOpen(false);
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) target.scrollIntoView({block: "start"});
      else if (!window.location.hash || window.location.hash === "#home") window.scrollTo(0, 0);
    };
    const frame = requestAnimationFrame(followAnchor);
    window.addEventListener("hashchange", followAnchor);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", followAnchor); document.body.classList.remove("landingMode"); };
  }, []);
  useEffect(() => {
    const escape = event => { if (event.key === "Escape" && menuOpen) {setMenuOpen(false); menuButton.current?.focus();} };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [menuOpen]);
  return <div className="landingPage" id="home">
    <a className="lpSkipLink" href="#landing-content" onClick={event => {event.preventDefault(); document.getElementById("landing-content")?.focus();}}>Skip to content</a>
    {accountIntent && <LandingAccountDialog intent={accountIntent} onClose={closeAccount} />}
    <header className="lpHeader"><div className="lpHeaderInner"><Brand /><nav className={`lpNavigation${menuOpen ? " lpNavigationOpen" : ""}`} id="landing-navigation" aria-label="Product navigation"><a href="#product">Product</a><a href="#how-it-works">How it works</a><a href="#ai-privacy">AI & privacy</a><a href="#faq">FAQs</a><a className="lpMobileSignIn" href="#sign-in">Sign in</a></nav><div className="lpHeaderActions"><a className="lpSignIn" href="#sign-in">Sign in</a><a className="lpButton lpButtonSmall" href="#create-account">Get started</a><button className="lpMenuButton" ref={menuButton} type="button" aria-label={menuOpen ? "Close product navigation" : "Open product navigation"} aria-expanded={menuOpen} aria-controls="landing-navigation" onClick={() => setMenuOpen(value => !value)}><Icon name={menuOpen ? "close" : "menu"} /></button></div></div></header>
    <main className="lpMain" id="landing-content" tabIndex={-1}>
      <section className="lpHero lpContainer" aria-labelledby="landing-title">
        <div className="lpHeroAmbient" ref={heroMotion} data-replay="idle" aria-hidden="true"><i /><i /></div>
        <div className="lpHeroCopy">
          <h1 id="landing-title">Your numbers.<br />A clearer <span>direction.</span></h1>
          <p className="lpHeroDescription">Turn your spreadsheets into clear dashboards and insights.</p>
          <div className="lpHeroActions">
            <a className="lpButton" href="#create-account">Get started</a>
            <a className="lpButton lpButtonSecondary" href="#product"><Icon name="chart" size={16} />Explore preview</a>
          </div>
        </div>
        <DashboardPreview />
      </section>
      <div className="lpProofBand"><div className="lpContainer lpProofGrid"><div><strong>{Object.keys(BUSINESSES).length}</strong><span>business profiles</span></div><div><strong>{Object.keys(CHARTS).length}</strong><span>chart definitions</span></div><div><strong>CSV + Excel</strong><span>work with what you have</span></div><div><strong>Cloud or local</strong><span>choose your AI provider</span></div></div></div>
      <section className="lpSection lpContainer lpWorkflow" id="how-it-works" aria-labelledby="lp-workflow-title"><div className="lpSectionHeading"><p className="lpEyebrow">FROM SPREADSHEET TO SOMETHING USEFUL</p><h2 id="lp-workflow-title">Big-picture clarity.<br /><span>Small number of steps.</span></h2><p>You bring the data. We help you find the story.<br className="lpDesktopBreak" /> No dashboard built from scratch. No blank canvas.</p></div><WorkflowGraphic /><div className="lpSteps"><article><span className="lpStepIcon"><Icon name="upload" /></span><h3>Bring your spreadsheet</h3><p>Upload a sales file or start with a fictional sample. Confirm the columns so your numbers mean what they should.</p></article><article><span className="lpStepIcon"><Icon name="sliders" /></span><h3>Make it your business</h3><p>Choose the KPIs and charts that matter. Filter by dates, products, and categories to see the view you need.</p></article><article><span className="lpStepIcon"><Icon name="sparkle" /></span><h3>Find your next question</h3><p>Explore calculated insights or ask an AI assistant. See the supporting calculations alongside its explanation.</p></article></div></section>
      <section className="lpFeatureSection"><div className="lpContainer"><div className="lpFeatureHeading"><div><p className="lpEyebrow">PURPOSEFUL TOOLS. CLEARER DECISIONS.</p><h2>The detail you need.<br /><span>The perspective you want.</span></h2></div><p>From a quick morning check-in to a closer look at product performance, your workspace adapts to the question.</p></div><div className="lpFeatures"><article className="lpFeature lpFeatureWide"><span className="lpFeatureIcon"><Icon name="grid" size={23} /></span><h3>A dashboard that speaks your business.</h3><p>Business-specific chart recommendations for cafés, retail stores, salons, service shops, and more. Only show metrics your data can support.</p><div className="lpBusinessTags">{[["coffee", "Cafés"], ["bag", "Retail"], ["people", "Salons"], ["chart", "Service shops"]].map(([icon, label]) => <span key={label}><Icon name={icon} size={16} />{label}</span>)}</div></article><article className="lpFeature"><span className="lpFeatureIcon lpFeatureIconMint"><Icon name="chart" size={23} /></span><h3>Look closer. Stay oriented.</h3><p>Move from a focused business overview to a detailed, scrolling report with charts, summaries, and mapped dataset rows.</p><div className="lpDetailPreview" aria-hidden="true"><span><i /><i /><i /></span><div><i /><i /><i /></div></div></article><article className="lpFeature"><span className="lpFeatureIcon lpFeatureIconPeach"><Icon name="shield" size={23} /></span><h3>Evidence behind the explanation.</h3><p>Restricted SQL calculations use your selected records. Supporting tables help you check the numbers and put AI suggestions in perspective.</p><div className="lpVerifiedNote"><Icon name="check" size={16} />Your selection. Its supporting calculations.</div></article><article className="lpFeature lpFeatureWide lpFeatureQuiet"><span className="lpFeatureIcon"><Icon name="sliders" size={23} /></span><h3>Your data, at your pace.</h3><p>Customize KPI cards and chart types, explore filters, and keep working with Calculated answers whenever you prefer to go without a model.</p><div className="lpMiniFilters" aria-hidden="true"><span>Net sales</span><span>Gross margin</span><span>Matching orders</span><span>+ Your perspective</span></div></article></div></div></section>
      <section className="lpSection lpContainer lpAISection" id="ai-privacy" aria-labelledby="lp-ai-title"><div className="lpAICopy"><p className="lpEyebrow">INTELLIGENCE, WITH A CHOICE</p><h2 id="lp-ai-title">Ask naturally.<br /><span>Understand clearly.</span></h2><p>Go beyond “what happened?” with an assistant that can explore your selected data and explain the results in plain language.</p><div className="lpAIPoints"><div><span><Icon name="sparkle" size={19} /></span><p><strong>Choose how AI runs</strong>Use Gemini or Groq in the cloud, or explicitly connect your own local Ollama model.</p></div><div><span><Icon name="lock" size={19} /></span><p><strong>Know what goes where</strong>Cloud providers receive relevant context when selected. Local inference runs on your computer; the backend still processes your data.</p></div><div><span><Icon name="chart" size={19} /></span><p><strong>Keep the numbers in view</strong>AI interpretation can make mistakes. Inspect the supporting calculations before making a decision.</p></div></div></div><AssistantPreview /></section>
      <section className="lpFAQSection lpContainer" id="faq" aria-labelledby="lp-faq-title"><div><p className="lpEyebrow">A FEW THINGS WORTH KNOWING</p><h2 id="lp-faq-title">Good questions.<br /><span>Clear answers.</span></h2><p>Get to know the workspace<br />before you make it yours.</p></div><div className="lpFAQs">{faqs.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div></section>
      <section className="lpClosing lpContainer" aria-labelledby="lp-closing-title"><div className="lpClosingGraphic" ref={closingMotion} data-replay="idle" aria-hidden="true"><span /><span /><span /><span /></div><div><p className="lpEyebrow">YOUR DATA HAS SOMETHING TO SAY.</p><h2 id="lp-closing-title">Let’s make sense of it.</h2><p>Your next clear picture starts with a spreadsheet.</p></div><a className="lpButton lpButtonLight" href="#create-account">Get started with your data</a></section>
    </main>
    <footer className="lpFooter lpContainer"><div><Brand footer /><p>Business data. In perspective.</p></div><nav aria-label="Footer navigation"><a href="#product">Explore the product</a><a href="#ai-privacy">AI & privacy</a><a href="https://github.com/apcruzz/AI-Business-Insights-Generator" target="_blank" rel="noopener noreferrer">Project & documentation</a><a href="#sign-in">Open your workspace</a></nav><div className="lpFooterBottom"><span>© {new Date().getFullYear()} ABI — AI Business Insights</span><span>Built for a clearer view.</span></div></footer>
  </div>;
}
