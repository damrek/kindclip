import axe from "axe-core";

const OPTIONS: axe.RunOptions = {
  rules: {
    "color-contrast": { enabled: false },
    region: { enabled: false },
    "html-has-lang": { enabled: false },
    "document-title": { enabled: false },
    "landmark-one-main": { enabled: false },
    "page-has-heading-one": { enabled: false },
    bypass: { enabled: false },
    "meta-viewport": { enabled: false },
  },
};

export async function a11yViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, OPTIONS);
  return results.violations.map(
    (violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`,
  );
}
