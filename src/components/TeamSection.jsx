import React, { useRef, useState, useCallback } from 'react'
import { MotionConfig, motion, useMotionValue, useTransform, useSpring } from 'framer-motion'
import SectionHeader from './SectionHeader'

const TEAM = [
  {
  name: 'Talal Yousaf',
  role: 'Frontend Developer',
  focus: 'React.js · UI · API Integration · Responsive Design',

  bio: 'Builds the complete frontend application: React UI for the 3D farm view, virtual drone mission controls, AI image scanner and scan report, prediction history, field analytics, authentication screens, and responsive layouts for mobile and desktop. Integrates all FastAPI endpoints and presents AI prediction results to farmers in real time.',

  skills: [
    'React.js',
    'JavaScript',
    'HTML5',
    'CSS3',
    'Tailwind CSS',
    'Responsive Design',
    'REST APIs',
    'JWT Authentication',
    'English/Urdu Localization',
    'Vite',
    'Vercel'
  ],

  avatar: 'TY',
  color: 'var(--leaf)',

  tasks: [
    'React UI Development',
    '3D Farm View UI',
    'Drone Mission Controls UI',
    'AI Image Scanner & Report',
    'English/Urdu Localization',
    'FastAPI API Integration',
    'Authentication Screens',
    'Prediction History UI',
    'Field Analytics Dashboard',
    'Supported Crops Page',
    'Results Visualization',
    'Responsive Design',
    'Frontend Deployment (Vercel)'
  ],

  img: '/team/talal-frontend.jpg',
},
  {
  name: 'Seemab Jadoon',
  role: '3D Visualization Engineer',
  focus: 'Three.js · WebGL · Drone Simulation · 3D Farm',
  bio: 'Designs and develops the entire interactive 3D farm and virtual drone system using Three.js and WebGL. Responsible for the low-poly farm scene and GLB model pipeline, terrain and field rendering, realistic lighting and shadows, the simulated drone with four flight patterns (Lissajous, grid, spiral, crosshatch), mission HUD with live telemetry, camera views (overview, chase, drone-cam, top-down), survey coverage tracking, AI disease markers projected from the virtual nadir camera, the 2D crop-health map, minimap, and weak-GPU performance optimization for an immersive crop monitoring experience.',
  skills: [
    'Three.js',
    'WebGL',
    'GLSL Shaders',
    '3D Rendering',
    'GLB Model Loading',
    'Terrain & Field Generation',
    'Lighting & Shadows',
    'Drone Path Planning',
    'Camera Systems',
    'HUD & Telemetry',
    'Coverage Tracking',
    'Animation',
    'Performance Optimization'
  ],
  avatar: 'SJ',
  img: null,
  color: 'var(--info)',
  tasks: [
    '3D farm terrain & field visualization',
    'GLB model loading pipeline',
    'Virtual drone simulation',
    'Flight patterns (grid, spiral, crosshatch, Lissajous)',
    'Mission controls & pause/resume',
    'Camera views (overview, chase, drone-cam, top-down)',
    'Survey coverage & mission HUD',
    'Lighting & shadows',
    'AI disease markers in 3D',
    '2D crop-health map & minimap',
    'WebGL rendering & shaders',
    'Weak-GPU performance optimization',
    'Interactive 3D environment'
  ],

},
 {
  name: 'Fazal -E- Rabbi Abbasi',

  role: 'Lead Backend & AI Engineer',

  focus: 'FastAPI · AI/ML · RAG · Cloud · DevOps',

  bio: 'Lead developer of the AgriScan 3D backend, AI and deployment infrastructure. Responsible for scalable FastAPI REST APIs, secure JWT authentication and role-based authorization, MongoDB Atlas database design (including vector search for RAG), the full AI pipeline: YOLOv8n-cls crop disease classifier (38 PlantVillage classes) training, domain gate validation, NDVI vegetation analysis, drone image processing, the RAG Disease Advisor chatbot (knowledge base curation, Gemini embeddings, vector retrieval, Gemini LLM answers, dose guard, English/Urdu glossary, evaluation suite), PDF report generation, AWS S3 storage, optional Celery/Redis pipeline, Docker and Modal production deployment, and system integration with the frontend and 3D modules.',

  skills: [
    'Python',
    'FastAPI',
    'MongoDB Atlas',
    'Database Design',
    'JWT Authentication',
    'REST APIs',
    'YOLOv8',
    'PyTorch',
    'OpenCV',
    'NumPy',
    'Computer Vision',
    'AWS S3',
    'Docker',
    'Celery',
    'Redis',
    'ReportLab',
    'Git',
    'GitHub',
    'RAG',
    'LLM (Gemini)',
    'Vector Search',
    'MongoDB Atlas Vector Search',
    'Deployment',
    'Modal',
    'Docker',
    'Vercel',
    'CI/CD',
    'AI Model Deployment'
  ],

  avatar: 'FR',

  color: 'var(--gold)',

  tasks: [
    'Backend Architecture',
    'FastAPI REST APIs',
    'JWT Authentication & Authorization',
    'MongoDB Atlas Database Design',
    'Database Integration',
    'Image & Video Upload Pipeline',
    'AWS S3 Cloud Storage',
    'YOLOv8 Model Training',
    'YOLOv8 Model Deployment',
    'Crop Disease Detection',
    'NDVI Vegetation Analysis',
    'Drone Image Processing',
    'AI Inference Pipeline',
    '3D Point Cloud Processing',
    'PDF Report Generation',
    'Performance Optimization',
    'API Documentation',
    'Disease Advisor (RAG Chatbot)',
    'Knowledge Base Curation & Embeddings',
    'LLM Integration (Gemini)',
    'Urdu/English Advisor Localization',
    'Dose Guard & Safety Rules',
    'RAG Evaluation Suite',
    'Backend Deployment (Modal)',
    'Docker & CI/CD',
    'Cloud Infrastructure',
    'System Integration'
  ],

  img: '/team/fazalrabbi-backend.jpg',
}
]

function TiltCard({ member, index }) {
  const cardRef = useRef(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [3, -3]), { stiffness: 300, damping: 30 })
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-3, 3]), { stiffness: 300, damping: 30 })

  const handleMouseMove = useCallback((e) => {
    if (!cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    const mouseX = e.clientX - centerX
    const mouseY = e.clientY - centerY

    x.set(mouseX / (rect.width / 2))
    y.set(mouseY / (rect.height / 2))
  }, [x, y])

  const handleMouseLeave = useCallback(() => {
    x.set(0)
    y.set(0)
  }, [x, y])

  return (
    <motion.div
      ref={cardRef}
      className="agri-card p-6 flex flex-col gap-5 relative overflow-hidden group"
      style={{
        border: '1px solid var(--border)',
        transformStyle: 'preserve-3d',
        rotateX,
        rotateY,
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.6, delay: index * 0.12, ease: 'easeOut' }}
    >
      {/* Top accent line */}
      <div className="absolute top-0 left-0 right-0 h-0.5" style={{ background: `linear-gradient(90deg, ${member.color}, transparent)` }} />

      {/* Profile header */}
      <motion.div
        className="flex items-start gap-4"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <motion.div
          className="w-20 h-20 rounded-full overflow-hidden shrink-0 flex items-center justify-center relative"
          style={{
            border: '2px solid var(--brand-line)',
            background: 'var(--surface-soft)',
            transformStyle: 'preserve-3d',
          }}
          whileHover={{ scale: 1.04 }}
          transition={{ duration: 0.3 }}
        >
          {member.img ? (
            <img
              src={member.img}
              alt={member.name}
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
              onError={e => { e.target.style.display = 'none' }}
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center select-none transition-transform duration-500 ease-out group-hover:scale-110"
              style={{
                background: `linear-gradient(135deg, ${member.color}33, ${member.color}14)`,
                color: member.color,
                fontFamily: "'Rajdhani', sans-serif",
                fontWeight: 800,
                fontSize: '34px',
                letterSpacing: '0.04em',
                textShadow:
                  '0 1px 0 rgba(255,255,255,0.18), 0 3px 0 rgba(0,0,0,0.35), 0 6px 14px rgba(0,0,0,0.5)',
                transform: 'translateZ(12px)',
              }}
              aria-label={member.name}
            >
              {member.avatar}
            </div>
          )}
          {/* Subtle inner ring */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{ boxShadow: 'inset 0 0 0 1px var(--border)' }}
          />
        </motion.div>
        <div style={{ transform: 'translateZ(30px)' }}>
          <div className="font-display font-700 text-xl" style={{ color: 'var(--foreground)', letterSpacing: '0.04em' }}>
            {member.name}
          </div>
          <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '12px', fontWeight: 650, color: member.color, marginTop: '4px' }}>
            {member.role}
          </div>
          <div className="meta-text" style={{ fontSize: '11.5px', marginTop: '3px' }}>
            {member.focus}
          </div>
        </div>
      </motion.div>

      {/* Bio with 3D depth */}
      <p style={{ color: 'var(--card-foreground)', fontSize: '13.5px', lineHeight: '1.7' }}>
        {member.bio}
      </p>

      {/* Tech stack */}
      <div>
        <div className="field-label" style={{ marginBottom: '10px' }}>
          Tech Stack
        </div>
        <div className="flex flex-wrap gap-2">
          {member.skills.map((s) => (
            <span
              key={s}
              className="px-2.5 py-1 rounded-md"
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: '11px',
                fontWeight: 550,
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                color: member.color,
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>

      {/* Responsibilities */}
      <div>
        <div className="field-label" style={{ marginBottom: '10px' }}>
          Responsibilities
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
          {member.tasks.map((t) => (
            <div key={t} className="flex items-start gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ background: member.color, marginTop: '6px' }}
              />
              <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11.5px', color: 'var(--card-foreground)', lineHeight: 1.5 }}>{t}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  )
}

export default function TeamSection() {
  return (
    <MotionConfig reducedMotion="user">
    <section className="py-10 md:py-14">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-50px' }}
        transition={{ duration: 0.6 }}
      >
        <SectionHeader
          label="The Team"
          title="Built by 3 specialists"
          description="Frontend, 3D visualization, and AI backend — each role engineered to make AgriScan 3D production-ready from day one."
        />
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {TEAM.map((member, index) => (
          <TiltCard key={member.name} member={member} index={index} />
        ))}
      </div>
    </section>
    </MotionConfig>
  )
}