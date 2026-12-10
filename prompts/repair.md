Your previous JSON response failed strict schema or inventory validation. Fix the errors and return ONLY the corrected valid JSON object.

## Validation Error Details
{validation_error}

## Previous Invalid Output
{invalid_output}

## Live Store Catalog (Reference Only Available SKUs with stock > 0)
{catalog_json}

## Instructions
1. Fix the exact field or SKU reported in the validation error.
2. Ensure every `sku` exists in the catalog above, has `stock >= quantity`, and is not duplicated.
3. Return ONLY raw valid JSON without markdown code fences or extra text.