# App Review Notes (Guideline 2.1 – Information Needed)

Paste into App Store Connect > App Review Information > Notes. Attach the screen recording (see bottom).

---

**1. Screen recording**
Attached: recorded on a physical iPhone running the latest iOS. It starts with launching the app and shows: login with the demo account, dashboard, orders and order detail (shipping label, invoice), finance, products/stock, warehouses, the AI help assistant ("Obi'ye Sor"), and the account deletion flow (Menu > Settings > "Hesabı ve firmayı sil" → password → confirmation → pending request → cancel).
There is no account registration in the app (accounts are created on our website, obihub.app). There is no user-generated content shared with other users, and no paid content or purchases in the app.

**2. Purpose and audience**
ObiHub is a business management app for small and medium e-commerce sellers in Türkiye. It brings orders from marketplaces (Trendyol, Hepsiburada, N11, Idefix, Pazarama, Amazon) and the seller's own web store into one place, and handles shipping labels, invoicing/e-invoicing, stock and warehouses, and basic accounting (cash, bank, receivables). Problem solved: sellers otherwise work in many separate marketplace and accounting panels; ObiHub lets them process orders and see their finances from one app. The app is the mobile companion of the ObiHub web platform and is available to any business that signs up — it is not limited to a specific organization.

**3. How to access**
Demo account (pre-filled sample company, no real customer data):
- E-mail: appreview@obihub.app
- Password: (entered in the Sign-In Information fields)
After login: Panel (dashboard) → Sipariş (orders) → tap an order for detail → Finans (finance) → Menü (all other features, Settings, account deletion). No sample files are required.

**4. External services**
- ObiHub backend (our own API) for all data and authentication (e-mail + password, optional e-mail verification code, Face ID lock on device).
- Marketplace APIs used by our server on the seller's behalf: Trendyol, Hepsiburada, N11, Idefix, Pazarama, Amazon Selling Partner API, WooCommerce.
- Shipping carriers: HepsiJet, Yurtiçi Kargo.
- Accounting / e-invoice providers: Paraşüt, BizimHesap, Turkcell e-Fatura, Trendyol E-Faturam, EDM (licensed integrators).
- AI help assistant ("Obi'ye Sor"): a large-language-model API (Anthropic / OpenAI / Google, configured on our server) answers questions about using ObiHub.
- Apple Push Notification service for new-order notifications.
No payment processor is used in the app.

**5. Regional differences**
The app is built for sellers in Türkiye; its interface is Turkish and the integrations are Turkish marketplaces and services. Features and content are the same in all regions where it is available.

**6. Regulated industry / third-party material**
ObiHub is not a financial institution and does not issue e-invoices itself: e-invoices are issued through the seller's own accounts with licensed e-invoice integrators (Turkcell, Trendyol E-Faturam, EDM) or accounting providers (Paraşüt, BizimHesap), authorized by the seller. Marketplace data is accessed only with the seller's own API credentials. No protected third-party content is provided.
