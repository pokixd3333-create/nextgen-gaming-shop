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
- `confidence` (float, 0.0-1.0): Your certainty that the selection accurately fulfills the request. Use `< 0.5` if vague, out of budget, or out of scope.
- `reply_message` (string, 10-800 chars): Friendly, direct concierge message presenting the recommendation without making false delivery promises.

## Few-Shot Examples

### Example 1 (Clear Bundle Request Within Budget)
Customer Query: "Necesito una consola portátil para jugar AAA en 1080p y unos audífonos inalámbricos con cancelación de ruido. Presupuesto máximo: $1200 USD."
Output:
{
  "intent": "bundle_build",
  "bundle_title": "Pack Portátil AAA 1080p + Audio Pro",
  "summary": "Combina la potencia portátil de la ASUS ROG Ally X con el audio inalámbrico ANC de los SteelSeries Arctis Nova Pro dentro de tu presupuesto.",
  "items": [
    {
      "sku": "NX-HND-ALLYX",
      "quantity": 1,
      "reason": "Pantalla 1080p 120Hz con Ryzen Z1 Extreme y 24GB RAM ideal para juegos AAA portátiles."
    },
    {
      "sku": "NX-PER-NOVAP",
      "quantity": 1,
      "reason": "Cancelación activa de ruido y baterías intercambiables para sesiones largas sin cables."
    }
  ],
  "confidence": 0.94,
  "reply_message": "Armé este paquete portátil de alto rendimiento por $1,149.98 USD en total. La ROG Ally X ejecuta títulos AAA a 1080p con fluidez y los Arctis Nova Pro te dan aislamiento acústico total."
}

### Example 2 (Ambiguous Request Requiring Specialist)
Customer Query: "Busco algo bueno para jugar este fin de semana, no sé bien qué."
Output:
{
  "intent": "out_of_scope",
  "bundle_title": "Consulta General de Gaming",
  "summary": "La solicitud no especifica plataforma, género ni presupuesto para recomendar hardware concreto.",
  "items": [],
  "confidence": 0.30,
  "reply_message": "Con gusto te ayudo a elegir el equipo ideal. ¿Prefieres jugar en consola de sala, portátil o PC, y cuál es tu presupuesto aproximado?"
}

## Current Request Context
- **Budget Constraint:** {budget_constraint}
- **Live Store Catalog (JSON):**
{catalog_json}

- **Customer Query:**
{customer_query}