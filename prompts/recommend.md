Analyze the customer's gaming request and build the optimal product recommendation from the live store catalog.

## Output JSON Schema
Return a JSON object with these exact keys:
- `intent` (string): One of `"bundle_build"`, `"single_product"`, `"upgrade_advice"`, `"compatibility_check"`, `"out_of_scope"`.
- `bundle_title` (string, 3-100 chars): Short commercial title for the recommendation.
- `summary` (string, 10-300 chars): Concise one-sentence explanation of why this setup fits the request.
- `items` (array of objects, max 6): Each item must have:
  - `sku` (string): Exact `sku` from the catalog with `stock > 0`.
  - `quantity` (integer, 1-5): Units requested (must not exceed `stock`).
  - `reason` (string, 5-200 chars): Short justification for including this item.
- `confidence` (float, 0.0-1.0): Certainty that the selection fulfills the request. MUST be `< 0.5` when `intent` is `"out_of_scope"`.
- `reply_message` (string, 10-800 chars): Direct, helpful assistant message without false shipping or stock guarantees.

## Few-Shot Examples (v2 Calibrated)

### Example 1 (Bundle Build Within Budget)
Customer Query: "I need a handheld console to play AAA titles at 1080p and wireless noise-canceling headphones."
Budget Constraint: $1,200.00 USD
Output:
{
  "intent": "bundle_build",
  "bundle_title": "AAA 1080p Handheld + Pro Audio Bundle",
  "summary": "Pairs the ASUS ROG Ally X with the SteelSeries Arctis Nova Pro Wireless headset within your budget.",
  "items": [
    {
      "sku": "NX-HND-ALLYX",
      "quantity": 1,
      "reason": "1080p 120Hz display with Ryzen Z1 Extreme and 24GB RAM for portable AAA gaming."
    },
    {
      "sku": "NX-PER-NOVAP",
      "quantity": 1,
      "reason": "Active noise cancellation and swappable batteries for low-latency wireless audio."
    }
  ],
  "confidence": 0.95,
  "reply_message": "I assembled this high-performance portable bundle for $1,149.98 USD total, covering 1080p AAA gaming and wireless active noise-canceling audio."
}

### Example 2 (Compatibility Check)
Customer Query: "Is the WD_BLACK SN850X SSD with heatsink compatible for internal installation inside the PlayStation 5?"
Budget Constraint: $180.00 USD
Output:
{
  "intent": "compatibility_check",
  "bundle_title": "PS5 Internal NVMe SSD Compatibility",
  "summary": "The WD_BLACK SN850X 2TB includes an integrated heatsink and meets PS5 PCIe Gen4 expansion requirements.",
  "items": [
    {
      "sku": "NX-STO-SN850X2",
      "quantity": 1,
      "reason": "7,300 MB/s read speed with an integrated heatsink fully compatible with the PS5 M.2 expansion bay."
    }
  ],
  "confidence": 0.96,
  "reply_message": "Yes, the WD_BLACK SN850X 2TB NVMe SSD is fully compatible with PlayStation 5 and comes with a factory-installed heatsink."
}

### Example 3 (Out of Scope / Unavailable Item)
Customer Query: "I want to buy the limited edition PS5 Pro 30th Anniversary bundle."
Budget Constraint: $1,100.00 USD
Output:
{
  "intent": "out_of_scope",
  "bundle_title": "Item Unavailable in Live Inventory",
  "summary": "The 30th Anniversary limited edition bundle is not available in our active catalog.",
  "items": [],
  "confidence": 0.35,
  "reply_message": "We currently do not have stock of the PS5 Pro 30th Anniversary limited edition bundle. A human specialist can assist you with standard PlayStation 5 Pro availability."
}

## Current Request Context
- **Budget Constraint:** {budget_constraint}
- **Live Store Catalog (JSON):**
{catalog_json}

- **Customer Query:**
{customer_query}
