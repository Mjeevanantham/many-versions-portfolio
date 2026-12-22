/* global document -- runs inside the page */
/** Every line of the résumé, as it stands on the recruiter page. */
export const resumeText = () =>
  [
    ...document.querySelectorAll(
      ['.letterhead', '.route', '.projects', '.skills']
        .map((part) => `${part} :is(p, h3, h4, dt, dd, span, a)`)
        .join(),
    ),
  ]
    .map((el) => el.textContent.replace(/\s+/g, ' ').trim())
    .join('\n');
