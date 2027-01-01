# Miss Abena Wig Fair

A responsive wig catalogue built with HTML, CSS, vanilla JavaScript and a small Node.js server. Customers browse styles, prepare a WhatsApp enquiry, or pay for a wig using Paystack. The server stores product listings, uploaded photos and order/notification status; no customer accounts are included.

## Preview

Set a separate password for each administrator before starting the server:

```sh
$env:ADMIN_PASSWORD="choose-a-long-private-password"
$env:SECOND_ADMIN_PASSWORD="choose-another-long-private-password"
npm install
npm start
```

Both passwords have the same permissions: add listings, replace images, delete listings and change prices. Keep them private and set both as environment variables on your Node hosting provider. Open `http://127.0.0.1:3000/admin.html` to sign in. On the hosted site, Miss Abena can open the same `/admin.html` address on her phone, sign in with her admin password, and use the Current wigs section to update a price or replace a photo. When adding a wig, the phone's image picker can choose an existing photo or take a new one. The server and `data/products.json` must be deployed together with persistent disk storage; a static-only host cannot save catalogue or image uploads.

## Deploy on Render

Create a Render Web Service from this project with the repository root as its root directory. Use `npm install` as the build command and `npm start` as the start command. The server listens on Render's `PORT`, serves `/` from `index.html`, and stores uploaded images under `images/uploads/` and JSON data under `data/`. Render's local filesystem may be ephemeral; attach and configure persistent storage for product uploads and shop/order data before relying on it between deploys.

Set the environment variables needed for the features you enable in Render's Environment settings. Never commit `.env` or real credentials. Required for administrator login:

- `ADMIN_PASSWORD`
- `SECOND_ADMIN_PASSWORD`

Required for live Paystack checkout and webhooks:

- `PUBLIC_BASE_URL` (the public HTTPS URL of the Render service)
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_WEBHOOK_SECRET`

Optional notification integrations:

- Hubtel SMS: `HUBTEL_SMS_CLIENT_ID`, `HUBTEL_SMS_CLIENT_SECRET`, `HUBTEL_SMS_FROM`, `SELLER_SMS_NUMBER`
- Resend email: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- Meta WhatsApp: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_RECEIPT_TEMPLATE`
- Optional WhatsApp settings: `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_GRAPH_VERSION`, `WHATSAPP_AWAY_MESSAGE`

Render provides `PORT`; do not hardcode it or add it as a secret. Configure Paystack and Meta webhooks to use the service's public HTTPS URL.

When adding a wig, upload its front photo and optionally its side, back and up to three other views. Existing listings can have their front photo replaced, side/back photos added, or individual photos removed. Customers can switch between the available angles on each product detail page. Each listing keeps at least one photo.

Admins can mark each wig Available or Sold out from the same phone/computer dashboard. Customers see the current status; sold-out styles cannot start checkout, but customers can still ask about restocking on WhatsApp. Existing products without an availability field remain available by default.

When adding or editing a wig, either admin can enter its length, lace type, color and hair type. These fields are optional; leave unknown specifications blank rather than guessing. Customers see the provided values on the product page, and can ask Miss Abena to confirm any details not yet listed. Existing style notes remain separate.

The admin dashboard lists online orders, customer delivery details, payment/receipt status, and lets either admin update delivery progress for paid orders. Delivery remains a quote: the wig is charged at checkout, while Miss Abena confirms the delivery fee and estimated timing directly with the customer. Either admin can edit the delivery message shown at checkout and add confirmed service areas, fees and timing when those details are available; delivery fees are not added to Paystack checkout.

Admins can enter a stock count and low-stock threshold for each wig. Existing wigs remain untracked until a real count is entered; the default warning threshold is two. The storefront labels low stock, and checkout rejects quantities above the entered count. Counts are manual and must be updated after each sale; they are not automatically reduced by orders. The existing Available/Sold out control remains available too.

Customers may submit a review with a buyer confirmation. A matching paid order reference and checkout email/phone adds a verified-purchase label; if payment cannot be matched, the review remains an unverified buyer attestation. All reviews require admin approval before appearing publicly. Reviews and orders are stored in the persistent `data/` directory, which should be access-controlled and backed up.

The homepage shows only approved reviews and builds its style links from the catalogue. Category images use the first product photo available for that style; upload actual wig photos from the admin rather than treating placeholders or editorial images as inventory.

The Deep Wave listing includes the supplied black mannequin photo, black texture close-up, and burgundy/copper color photo. It appears under both Curly Frontal Styles and Curly Closure Styles at GH₵250; no side-view photo was supplied, so none is represented as one.

The customer care page contains general fiber-safe guidance and the current returns wording. Either admin can edit the returns text; it currently says that terms have not been confirmed and asks customers to contact Miss Abena before ordering. Replace this notice only after the shop has confirmed its actual policy.

Customers viewing a sold-out wig can opt in with a Ghana phone number for a manual WhatsApp restock message. Either admin can open a prefilled WhatsApp chat, mark the request contacted, or delete it. The site does not send an automatic restock notification or reserve stock. Requests are stored in `data/restock-requests.json`; delete them when no longer needed.

The care and policies page includes a plain-language privacy notice covering order details, reviews and restock requests. It describes current app behavior; review it against the shop's actual practices and applicable requirements before launch.

The admin photo picker works with phone and laptop image libraries and camera options. Large photos and formats the browser can decode but the site cannot serve directly are converted to optimized JPEGs before upload. For local phone uploads, keep the server running, connect the phone and laptop to the same Wi-Fi, and open `http://<laptop-wifi-ip>:3000/admin.html` on the phone. For uploads from other locations, deploy this Node server with persistent storage and HTTPS, then use the hosted admin URL.

## Configure before publishing

1. Edit `js/config.js`: set the WhatsApp number in international digits only (Ghana: 233 followed by the number without its leading zero). Add verified phone, email, location and HTTPS social URLs. An empty WhatsApp number opens a message preview with a copy button until the number is configured.
2. The current wig names and prices are stored in `data/products.json` and mirrored in `js/products.js` for static previews. Use `/admin.html` to upload the seller's real photographs and manage listings. Confirm any product details that were not supplied before adding them to descriptions.
3. Replace the illustrative editorial photos in `images/` and the story and draft statements in `about.html`. Upload real wig photos through the admin and update image alt text to match them. Homepage reviews are loaded from the approved customer reviews.
4. Review the brand and contact copy, then upload the HTML files, `css/`, `js/` and `images/` together. Check WhatsApp links on a phone after deployment.

## Site structure

- `index.html`: homepage and collections
- `shop.html`: searchable catalogue with category filters
- `product.html?id=...`: shareable product details
- `checkout.html?id=...` and `payment-complete.html`: secure checkout and verified payment status
- `care.html`: general wig care and current returns information
- `about.html` and `contact.html`: brand information and enquiry form
- `js/config.js`: central business and WhatsApp configuration
- `js/products.js`: catalogue data
- `js/main.js`, `js/checkout.js`, `js/payment-result.js`: shared site behavior, checkout, and payment result handling
- `css/style.css`: responsive design system

The contact form validates input in the browser and prepares a WhatsApp message. It does not send email or store submissions.

## Payments and order notifications

Checkout and automated Paystack receipts run only on the Node server. They require a public HTTPS deployment with persistent storage; static previews and the local Wi-Fi admin URL cannot accept live payments or receive provider webhooks. The server calculates the amount from the current product price and charges only for the wig. Delivery is confirmed and charged separately by Miss Abena.

Customers can also choose manual Mobile Money transfer to 0256416073, with the expected account name Nurudeen Salamana. The displayed name is an instruction, not a way to change the wallet's registered name; customers should only proceed if the name shown by the payment provider matches. The server creates a pending order; an admin must verify the transfer in the MoMo account and confirm it from the Orders dashboard before treating it as paid. Customers are instructed to include the order reference when contacting the seller on WhatsApp. Never ask for a customer's PIN or OTP. Pending manual MoMo orders do not reserve stock, so update stock counts after verifying each payment.

Set these as private server environment variables in the hosting provider (never put provider credentials in `js/` files, commit them, or send them in chat):

| Variable | Purpose |
| --- | --- |
| `PUBLIC_BASE_URL` | Public HTTPS origin, for example `https://your-site.example` |
| `PAYSTACK_SECRET_KEY` | Paystack secret API key; use the test key while testing |
| `PAYSTACK_WEBHOOK_SECRET` | Paystack webhook signing secret, as shown in Paystack webhook settings |
| `HUBTEL_SMS_CLIENT_ID` / `HUBTEL_SMS_CLIENT_SECRET` | Hubtel SMS API credentials |
| `HUBTEL_SMS_FROM` | Approved Hubtel sender ID |
| `SELLER_SMS_NUMBER` | Miss Abena's Ghana phone number, in local or international format |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Resend API key and verified sender address |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Cloud API credentials |
| `WHATSAPP_APP_SECRET` | Meta app secret used to validate webhook signatures |
| `WHATSAPP_VERIFY_TOKEN` | Private token chosen for Meta webhook verification |
| `WHATSAPP_RECEIPT_TEMPLATE` | Approved WhatsApp utility template name for paid receipts |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Template language code; defaults to `en` |
| `WHATSAPP_GRAPH_VERSION` | Graph API version; defaults to `v23.0` |
| `WHATSAPP_AWAY_MESSAGE` | Optional custom new-conversation acknowledgement |

Configure these webhook callback URLs in the provider dashboards:

- Paystack: `https://your-site.example/api/webhooks/paystack`
- Meta WhatsApp: `https://your-site.example/api/webhooks/whatsapp`

In Meta, subscribe the app to WhatsApp message events. The server validates Meta's webhook signature and acknowledges a new sender at most once per 24 hours. WhatsApp does not expose a reliable business online/offline flag, so the acknowledgement is sent for new conversations rather than based on actual presence. Paid-order WhatsApp receipts use an approved utility template and are sent only when the customer opts in at checkout. Configure that template with five body placeholders, in order: customer name, order reference, wig name, quantity, and amount paid. Hubtel may also require the hosting server's public IP to be allowlisted before it accepts SMS requests.

After signing in at `/admin.html`, either admin can edit and save the automatic reply from a phone or computer. This only changes the reply text; it does not replace the required public server, Meta credentials, or verified webhook.

After Paystack confirms payment, the server attempts an email receipt, SMS receipt, opted-in WhatsApp receipt, and seller SMS. A provider failure is recorded per channel and does not undo a confirmed payment. The records are in `data/orders.json`; retry failed notifications through the authenticated `POST /api/orders/<reference>/retry-notifications` endpoint using the admin session's `x-admin-key` header. Protect the server and its data directory because order records contain customer contact and delivery details.

Only display live checkout once all provider credentials, approved sender/template settings, HTTPS host, and webhooks are configured. Test with Paystack test credentials and provider test facilities before switching to live payments. A successful response from the payment-result page or a payment receipt is based on server-side Paystack transaction verification, not the browser redirect alone.

## Image and font credits

The included Pexels images are illustrative editorial photography, not photographs of actual inventory. Replace them with approved product photography before launch. Pexels license: https://www.pexels.com/license/

- Hero: Kadiatou Baldé — https://www.pexels.com/photo/portrait-of-smiling-young-woman-with-afro-hair-18039499/
- Silk Straight: Bigshow Lamar Campton — https://www.pexels.com/photo/18307159/
- Crown Curls: Marcos Felipe — https://www.pexels.com/photo/15306981/
- Soft Glam: Fernanda Leticia — https://www.pexels.com/photo/33757713/
- Twist Volume: Heyy Kazz — https://www.pexels.com/photo/7533027/
- Soft: Polina Tankilevitch — https://www.pexels.com/photo/4820567/
- Studio: RDNE Stock project — https://www.pexels.com/photo/6923450/

Cormorant Garamond and DM Sans are locally hosted Google Fonts distributed under the SIL Open Font License. See `css/fonts/` for license notices.
