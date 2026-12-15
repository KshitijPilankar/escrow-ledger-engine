<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="pageFullTitle" value="Milestone Escrow: get paid for the work you finish" />
<c:set var="pageDescription" value="Milestone Escrow locks the payment before work starts and releases it when the work is approved, so freelancers and clients can both see where the money is." />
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

<main class="landing">

    <section class="hero" aria-labelledby="hero-title">
        <div class="wrap hero__grid">
            <div class="hero__copy">
                <p class="eyebrow">For freelancers and clients</p>
                <h1 id="hero-title" class="display">Get paid for the work you finish. <span class="display__soft">Pay only for the work you get.</span></h1>
                <p class="lede">The client locks the money before work starts. It is released when the work is approved. Both sides can see exactly where it is.</p>
                <div class="cta-row">
                    <a href="${pageContext.request.contextPath}/register" class="btn btn--primary btn--lg">Start a protected payment</a>
                    <a href="#how-it-works" class="link-action">See how it works</a>
                </div>
                <p class="small-print">Amounts in INR. Demo environment with a simulated payment gateway.</p>
            </div>
            <div class="hero__media">
                <%@ include file="fragments/media-frame.jspf" %>
            </div>
        </div>
    </section>

    <section class="section-block" aria-labelledby="problem-title">
        <div class="wrap">
            <div class="section-block__head">
                <p class="eyebrow">The problem</p>
                <h2 id="problem-title" class="h2">Someone always has to go first.</h2>
            </div>
            <div class="problem-grid">
                <div class="problem-card">
                    <span class="tag">Freelancer</span>
                    <p>You delivered the work, then waited weeks for the invoice to be paid.</p>
                </div>
                <div class="problem-card">
                    <span class="tag">Client</span>
                    <p>You paid upfront and the work never arrived, or came back wrong.</p>
                </div>
            </div>
            <p class="problem-line">So you argue over chat screenshots, and nobody can prove where the money is.</p>
        </div>
    </section>

    <section id="how-it-works" class="section-block section-block--band" aria-labelledby="steps-title">
        <div class="wrap">
            <div class="section-block__head">
                <p class="eyebrow">Three steps</p>
                <h2 id="steps-title" class="h2">How it works</h2>
            </div>
            <%@ include file="fragments/flow-steps.jspf" %>
            <div class="money-position-wrap">
                <p class="eyebrow eyebrow--muted">Where the money is (example)</p>
                <div class="money-position" role="group" aria-label="Example of where the money is">
                    <span class="money-position__box">Client pays</span>
                    <span class="money-position__arrow" aria-hidden="true">&rarr;</span>
                    <span class="money-position__box" aria-current="true">Escrow</span>
                    <span class="money-position__arrow" aria-hidden="true">&rarr;</span>
                    <span class="money-position__box">Freelancer&rsquo;s wallet</span>
                    <span class="money money-position__amount">₹45,000.00</span>
                </div>
            </div>
        </div>
    </section>

    <section class="section-block" aria-labelledby="example-title">
        <div class="wrap example">
            <div class="example__copy">
                <p class="eyebrow">One milestone, four clear steps</p>
                <h2 id="example-title" class="h2">Everyone sees the same progress.</h2>
                <ul class="example__list">
                    <li>The stepper shows where the milestone is.</li>
                    <li>The next action is always the one solid button.</li>
                    <li>If you do nothing, the screen says what will happen and when.</li>
                </ul>
                <a href="${pageContext.request.contextPath}/register" class="btn btn--primary btn--lg">Start a protected payment</a>
            </div>
            <div class="example__panel">
                <div class="example-card">
                    <div class="example-card__head">
                        <div>
                            <h3 class="example-card__title">Homepage design</h3>
                            <p class="example-card__meta">Milestone 2 of 3 &middot; Aarav Mehta pays Priya Nair</p>
                        </div>
                        <span class="money milestone__amount">₹45,000.00</span>
                    </div>
                    <div data-stepper="FUNDED">
                        <noscript><p class="next-cue">Funded: the money is locked and the work can start.</p></noscript>
                    </div>
                    <p class="next-cue"><span class="next-cue__label">What happens next?</span> <span class="next-cue__text">₹45,000.00 is locked. Priya delivers the work, then Aarav has a review window to approve it.</span></p>
                    <p class="tag tag--example">Example (not a real contract)</p>
                </div>
            </div>
        </div>
    </section>

    <section id="proof" class="section-block section-block--band" aria-labelledby="proof-title">
        <div class="wrap">
            <div class="section-block__head">
                <p class="eyebrow">Proof</p>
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
            <p class="proof-link"><a class="link" href="${pageContext.request.contextPath}/login">See how the ledger proves it</a></p>
        </div>
    </section>

    <section id="questions" class="section-block" aria-labelledby="faq-title">
        <div class="wrap">
            <div class="section-block__head">
                <p class="eyebrow">Questions</p>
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
                    <div class="disclosure__body"><p>No. This is a demo with a simulated payment gateway. The rules, ledger and timers are real; the bank is not.</p></div>
                </details>
            </div>
        </div>
    </section>

    <section class="section-block" aria-label="Get started">
        <div class="wrap">
            <div class="cta-band">
                <div class="cta-band__lines">
                    <p>Without protection: weeks chasing an invoice, or paying for work that never arrives.</p>
                    <p>With it: work delivered, money released, and a receipt both sides can read.</p>
                </div>
                <a href="${pageContext.request.contextPath}/register" class="btn btn--primary btn--lg">Start a protected payment</a>
            </div>
        </div>
    </section>
</main>

<%@ include file="fragments/footer.jspf" %>
