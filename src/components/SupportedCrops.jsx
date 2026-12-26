import React from 'react'

// Real class list read from the deployed YOLOv8n-cls checkpoint
// (model.names, 38 PlantVillage classes). Keep in sync with the model —
// do not add crops the checkpoint does not know.
const CROPS = [
  { name: 'Tomato', diseases: ['Bacterial spot', 'Early blight', 'Late blight', 'Leaf mold', 'Septoria leaf spot', 'Spider mites', 'Target spot', 'Mosaic virus', 'Yellow leaf curl', 'Healthy'], accent: true },
  { name: 'Apple', diseases: ['Scab', 'Black rot', 'Cedar apple rust', 'Healthy'] },
  { name: 'Corn', diseases: ['Gray leaf spot', 'Common rust', 'Northern leaf blight', 'Healthy'] },
  { name: 'Potato', diseases: ['Early blight', 'Late blight', 'Healthy'] },
  { name: 'Grape', diseases: ['Black rot', 'Esca', 'Leaf blight', 'Healthy'] },
  { name: 'Pepper', diseases: ['Bacterial spot', 'Healthy'] },
  { name: 'Peach', diseases: ['Bacterial spot', 'Healthy'] },
  { name: 'Cherry', diseases: ['Powdery mildew', 'Healthy'] },
  { name: 'Strawberry', diseases: ['Leaf scorch', 'Healthy'] },
  { name: 'Squash', diseases: ['Powdery mildew'] },
  { name: 'Orange', diseases: ['Citrus greening (HLB)'] },
  { name: 'Blueberry', diseases: ['Healthy'] },
  { name: 'Raspberry', diseases: ['Healthy'] },
  { name: 'Soybean', diseases: ['Healthy'] },
]

const CropCard = ({ crop, index }) => {
  const hasHealthy = crop.diseases.some((d) => d.toLowerCase() === 'healthy')
  const diseaseCount = crop.diseases.filter((d) => d.toLowerCase() !== 'healthy').length
  const subtitle = diseaseCount > 0
    ? `${diseaseCount} disease${diseaseCount > 1 ? 's' : ''}${hasHealthy ? ' + healthy' : ''}`
    : 'healthy only'

  return (
    <div
      className="agri-card crop-card"
      style={{ animationDelay: `${index * 35}ms` }}
    >
      <div className="crop-card-head">
        <span className="crop-initial" aria-hidden="true">
          {crop.name[0]}
        </span>
        <div>
          <h3 className="crop-name font-display">{crop.name}</h3>
          <span className="crop-count">{subtitle}</span>
        </div>
        {crop.accent && <span className="crop-badge">MOST CLASSES</span>}
      </div>
      <div className="crop-chips">
        {crop.diseases.map((d) => (
          <span
            key={d}
            className={`crop-chip ${d === 'Healthy' ? 'chip-healthy' : 'chip-disease'}`}
          >
            {d}
          </span>
        ))}
      </div>
    </div>
  )
}

export default function SupportedCrops() {
  return (
    <section className="py-12 md:py-16" id="supported-crops">
      <div className="section-head">
        <span className="eyebrow">Model Capabilities</span>
        <h2 className="section-title">Supported Crops &amp; Diseases</h2>
        <p className="section-lead">
          Trained YOLOv8n classifier · 38 PlantVillage classes · disease
          names shown exactly as the model reports them.
        </p>
      </div>

      <div className="crop-grid">
        {CROPS.map((crop, i) => (
          <CropCard key={crop.name} crop={crop} index={i} />
        ))}
      </div>
    </section>
  )
}
