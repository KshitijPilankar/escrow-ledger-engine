# Security backlog

Deferred from the security audit fixes on `fix/security-audit`.

| Item | Why it matters |
|---|---|
| Email verification on registration | Anyone can register an address they do not own. |
| Razorpay refund and chargeback webhooks | Dashboard refunds and disputes are not reflected in the ledger. |
| Spring Boot and Tomcat upgrades | Pick up upstream security patches. |
| Shared rate-limit store | Limits are counted in memory, so they reset on restart and are per instance. |
| Content-Security-Policy header | Not added: the JSP pages load Tailwind from a CDN and would need it listed. |
