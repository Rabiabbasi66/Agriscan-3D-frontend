// Shared section header — eyebrow label, big title, description.
// Stacked vertically and left-aligned with the cards below it.
export default function SectionHeader({ label, title, description, action }) {
  return (
    <div className="section-head">
      <span className="eyebrow">{label}</span>
      <div className="section-title-row">
        <h2 className="section-title">{title}</h2>
        {action}
      </div>
      {description ? <p className="section-lead">{description}</p> : null}
    </div>
  )
}
