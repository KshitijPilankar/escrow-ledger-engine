<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="pageFullTitle" value="Milestone Escrow: get paid for the work you finish" />
<c:set var="pageDescription" value="Milestone Escrow locks the payment before work starts and releases it when the work is approved, so freelancers and clients can both see where the money is." />
<c:set var="siteFooter" value="${true}" />
<%@ include file="fragments/header.jspf" %>

<header class="landing-header">
    <div class="wrap landing-header__inner">
        <a href="${pageContext.request.contextPath}/" class="app-brand" aria-label="Milestone Escrow home">
            <span class="app-brand__mark" aria-hidden="true">ME</span>
            <span class="app-brand__name">Milestone Escrow</span>
        </a>
        <nav class="landing-nav" aria-label="On this page">
            <a href="#how-it-works" class="nav-link">How it works</a>
            <a href="#proof" class="nav-link">Proof</a>
            <a href="#questions" class="nav-link">Questions</a>
        </nav>
        <a href="${pageContext.request.contextPath}/login" class="btn btn--quiet">Sign in</a>
    </div>
</header>

<main id="main-content" class="landing" tabindex="-1">

    <section class="hero" aria-labelledby="hero-title">
        <div class="wrap hero__grid">
            <div class="hero__copy">
                <p class="eyebrow">Milestone escrow for freelance work</p>
                <h1 id="hero-title" class="display">Get paid for the work you finish. <span class="display__soft">Pay only for the work you get.</span></h1>
                <p class="lede">The client locks the money before work starts. It is released when the work is approved. Both sides can see exactly where it is.</p>
                <div class="cta-row">
                    <a href="${pageContext.request.contextPath}/register" class="btn btn--primary btn--lg">Start a protected payment</a>
                    <a href="#how-it-works" class="link-action">See how it works</a>
                </div>
                <p class="small-print">Amounts in INR. The payment gateway is simulated.</p>
            </div>

            <%-- HeroStage. The interactive example is the default. When the launch video exists, set it here and a
                 two-option switch appears above the card (landing.js); the card stays the first view:
                 <c:set var="video_src" value="${pageContext.request.contextPath}/video/launch.mp4" /> --%>
            <div class="hero__media hero-stage" data-hero-stage
                 <c:if test="${not empty video_src}">data-video-src="<c:out value='${video_src}'/>"</c:if>>
                <c:if test="${not empty video_src}">
                    <div class="segmented hero-stage__switch" role="group" aria-label="What to show">
                        <button type="button" aria-pressed="true" data-stage-view="demo">Try the example</button>
                        <button type="button" aria-pressed="false" data-stage-view="video">Watch the video</button>
                    </div>
                </c:if>

                <%-- EscrowDemo (protected anchor). Server-rendered in the Lock state; landing.js steps through it.
                     Static example data, no request. Figures change at once; only the coin on the track moves. --%>
                <article class="example-card escrow-demo" data-stage-panel="demo" data-escrow-demo data-step="lock"
                         aria-labelledby="demo-title">
                    <div class="example-card__head">
                        <div>
                            <p class="escrow-demo__eyebrow">Example milestone · not a real contract</p>
                            <h2 id="demo-title" class="example-card__title">Homepage design</h2>
                            <p class="example-card__meta">Milestone 2 of 3 · Aarav Mehta pays Priya Nair</p>
                        </div>
                        <span class="money escrow-demo__amount">₹45,000.00</span>
                    </div>

                    <ol class="demo-steps" aria-label="Step through the example">
                        <li class="demo-steps__item">
                            <button type="button" class="demo-step" data-demo-step="lock" data-state="current" aria-pressed="true">
                                <span class="demo-step__node" aria-hidden="true">1</span>
                                <span class="demo-step__text"><span class="demo-step__verb">Lock</span><span class="demo-step__who">Aarav pays in</span></span>
                            </button>
                        </li>
                        <li class="demo-steps__item">
                            <button type="button" class="demo-step" data-demo-step="deliver" data-state="todo" aria-pressed="false">
                                <span class="demo-step__node" aria-hidden="true">2</span>
                                <span class="demo-step__text"><span class="demo-step__verb">Deliver</span><span class="demo-step__who">Priya uploads</span></span>
                            </button>
                        </li>
                        <li class="demo-steps__item">
                            <button type="button" class="demo-step" data-demo-step="release" data-state="todo" aria-pressed="false">
                                <span class="demo-step__node" aria-hidden="true">3</span>
                                <span class="demo-step__text"><span class="demo-step__verb">Release</span><span class="demo-step__who">Aarav approves</span></span>
                            </button>
                        </li>
                    </ol>

                    <div class="money-track" data-holder="escrow">
                        <div class="money-track__rail" aria-hidden="true">
                            <span class="money-track__node"></span>
                            <span class="money-track__line" data-line="in"></span>
                            <span class="money-track__node"></span>
                            <span class="money-track__line" data-line="out"></span>
                            <span class="money-track__node"></span>
                            <span class="money-track__coin">₹</span>
                        </div>
                        <dl class="money-track__labels">
                            <div class="money-track__label">
                                <dt>Payment gateway</dt>
                                <dd class="muted">Aarav pays here</dd>
                            </div>
                            <div class="money-track__label">
                                <dt>Escrow</dt>
                                <dd class="money" data-demo-escrow>₹45,000.00</dd>
                            </div>
                            <div class="money-track__label">
                                <dt>Priya&rsquo;s wallet</dt>
                                <dd class="money" data-demo-wallet>₹0.00</dd>
                            </div>
                        </dl>
                    </div>

                    <%-- The three step texts share one grid cell, so the card keeps the height of the longest
                         and nothing on the page moves when a step is picked. Only the visible one is read out. --%>
                    <div class="demo-swap">
                        <div class="demo-swap__state" data-variant="lock" data-on>
                            <p class="flow-badge" data-tone="funded">
                                <span class="flow-badge__route">Gateway → Escrow</span>
                                <span class="flow-badge__text">₹45,000.00 moved from the payment gateway into escrow.</span>
                            </p>
                            <p class="next-cue"><span class="next-cue__label">What happens next?</span> <span class="next-cue__text">Priya sees the money is locked and starts the work.</span></p>
                        </div>
                        <div class="demo-swap__state" data-variant="deliver">
                            <p class="flow-badge" data-tone="submitted">
                                <span class="flow-badge__route">No money moves</span>
                                <span class="flow-badge__text">₹45,000.00 stays in escrow while Aarav has 72 hours to review the work.</span>
                            </p>
                            <p class="next-cue"><span class="next-cue__label">What happens next?</span> <span class="next-cue__text">Aarav approves, asks for changes, or raises a dispute. If nobody acts, the money is released when the window closes.</span></p>
                        </div>
                        <div class="demo-swap__state" data-variant="release">
                            <p class="flow-badge" data-tone="released">
                                <span class="flow-badge__route">Escrow → Priya&rsquo;s wallet</span>
                                <span class="flow-badge__text">₹45,000.00 moved from escrow to Priya&rsquo;s wallet.</span>
                            </p>
                            <p class="next-cue"><span class="next-cue__label">What happens next?</span> <span class="next-cue__text">Done. Both sides get a receipt, and the two ledger entries sum to zero.</span></p>
                        </div>
                    </div>
                    <p class="sr-only" role="status" data-demo-live></p>
                    <noscript><p class="small-print">Turn on JavaScript to step through the example.</p></noscript>
                </article>

                <c:if test="${not empty video_src}">
                    <div data-stage-panel="video" hidden>
                        <%@ include file="fragments/media-frame.jspf" %>
                    </div>
                </c:if>
            </div>
        </div>
    </section>

    <section class="section-block" aria-labelledby="problem-title">
        <div class="wrap">
            <div class="section-block__head">
                <h2 id="problem-title" class="h2">Someone always has to go first.</h2>
            </div>
            <div class="problem-grid">
                <p>A freelancer delivers the work, then waits weeks for the invoice to be paid.</p>
                <p>A client pays upfront, and the work never arrives or comes back wrong.</p>
            </div>
            <p class="problem-line">So they argue over chat screenshots, and nobody can prove where the money is.</p>
        </div>
    </section>

    <section id="how-it-works" class="section-block section-block--band" aria-labelledby="steps-title">
        <div class="wrap">
            <div class="section-block__head">
                <h2 id="steps-title" class="h2">How it works</h2>
            </div>
            <%@ include file="fragments/flow-steps.jspf" %>
        </div>
    </section>

    <section id="proof" class="section-block" aria-labelledby="proof-title">
        <div class="wrap">
            <div class="section-block__head">
                <h2 id="proof-title" class="h2">Checked by tests, visible in the ledger</h2>
            </div>
            <div class="proof-grid">
                <div class="stat-tile stat-tile--stacked">
                    <div class="stat-tile__body"><p class="stat-tile__label">Fifty simultaneous approvals of one milestone pay out exactly once.</p></div>
                    <p class="stat-tile__figure tabular">50 &rarr; 1</p>
                </div>
                <div class="stat-tile stat-tile--stacked">
                    <div class="stat-tile__body"><p class="stat-tile__label">Every ledger transaction sums to zero, enforced by the database.</p></div>
                    <p class="stat-tile__figure tabular">= 0</p>
                </div>
                <div class="stat-tile stat-tile--stacked">
                    <div class="stat-tile__body"><p class="stat-tile__label">A retried request has its effect once, so a double tap cannot charge twice.</p></div>
                    <p class="stat-tile__figure tabular">1&times;</p>
                </div>
                <div class="stat-tile stat-tile--stacked">
                    <div class="stat-tile__body"><p class="stat-tile__label">Money is tracked in whole paise, never decimals.</p></div>
                    <p class="stat-tile__figure tabular">₹0.01</p>
                </div>
            </div>
            <p class="proof-link"><a class="link-action" href="${pageContext.request.contextPath}/login">Sign in to open the live ledger</a></p>
        </div>
    </section>

    <section id="questions" class="section-block section-block--band" aria-labelledby="faq-title">
        <div class="wrap">
            <div class="section-block__head">
                <h2 id="faq-title" class="h2">Before you start</h2>
            </div>
            <div class="faq">
                <details class="disclosure">
                    <summary>What if we disagree?</summary>
                    <div class="disclosure__body"><p>Either side can raise a dispute. A neutral arbitrator reads the evidence and sends the full amount to one side.</p></div>
                </details>
                <details class="disclosure">
                    <summary>What if the client goes quiet?</summary>
                    <div class="disclosure__body"><p>After you deliver, the client has a review window set on the contract. If they do nothing, the money is released to you automatically.</p></div>
                </details>
                <details class="disclosure">
                    <summary>What if the freelancer never delivers?</summary>
                    <div class="disclosure__body"><p>Once the due date and a 48-hour grace period have passed, the client can take the money back.</p></div>
                </details>
                <details class="disclosure">
                    <summary>Is this real money?</summary>
                    <div class="disclosure__body"><p>No. The payment gateway is simulated. The rules, ledger and timers are real; the bank is not.</p></div>
                </details>
            </div>
        </div>
    </section>

    <section class="section-block" aria-label="Get started">
        <div class="wrap">
            <div class="cta-band">
                <p class="cta-band__line">Work delivered, money released, and a receipt both sides can read.</p>
                <a href="${pageContext.request.contextPath}/register" class="btn btn--primary btn--lg">Start a protected payment</a>
            </div>
        </div>
    </section>
</main>

<script src="${pageContext.request.contextPath}/js/landing.js"></script>
<%@ include file="fragments/footer.jspf" %>
