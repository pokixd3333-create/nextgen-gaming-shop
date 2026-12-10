from pathlib import Path


class PromptLoader:
    def __init__(self, prompts_dir: Path) -> None:
        self.prompts_dir = prompts_dir

    def load(self, filename: str) -> str:
        path = self.prompts_dir / filename
        if not path.exists():
            raise FileNotFoundError(f"Prompt template not found: {path}")
        return path.read_text(encoding="utf-8").strip()

    def render_recommend(
        self,
        customer_query: str,
        catalog_json: str,
        budget_usd: float | None = None,
    ) -> str:
        template = self.load("recommend.md")
        budget_str = (
            f"${budget_usd:,.2f} USD"
            if budget_usd is not None
            else "No strict budget limit specified"
        )
        return (
            template.replace("{budget_constraint}", budget_str)
            .replace("{catalog_json}", catalog_json)
            .replace("{customer_query}", customer_query)
        )

    def render_repair(
        self,
        validation_error: str,
        invalid_output: str,
        catalog_json: str,
    ) -> str:
        template = self.load("repair.md")
        return (
            template.replace("{validation_error}", validation_error)
            .replace("{invalid_output}", invalid_output)
            .replace("{catalog_json}", catalog_json)
        )
