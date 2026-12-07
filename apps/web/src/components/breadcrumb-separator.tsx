/** The RTL breadcrumb separator: always points left (toward what comes next in Arabic). */
export function BreadcrumbSeparator() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="mx-1.5 inline-block size-3.5 align-[-0.15em]"
    >
      <path
        d="M10 3.5 5.5 8l4.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
