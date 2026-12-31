import React, { useRef, useState, useCallback } from 'react'
import { MotionConfig, motion, useMotionValue, useTransform, useSpring } from 'framer-motion'

const TEAM = [
  {
  name: 'Talal Yousaf',
  role: 'Frontend Developer',
  focus: 'React.js · API Integration · Responsive UI',

  bio: 'Builds the complete frontend application by integrating FastAPI APIs, authentication, AI prediction results, the Disease Advisor chat, interactive dashboards, and responsive interfaces that allow farmers to upload drone images, monitor crop health, and visualize disease analysis in real time.',

  skills: [
    'React.js',
    'JavaScript',
    'HTML5',
    'CSS3',
    'Responsive Design',
    'Disease Advisor Chat UI',
    'English/Urdu Localization'
  ],

  avatar: 'TY',
  color: 'var(--leaf)',

  tasks: [
    'React UI Development',
    'FastAPI API Integration',
    'Authentication',
    'Image Upload',
    'Dashboard',
    'Results Visualization',
    'Responsive Design',
    'Disease Advisor Chat'
  ],

  img: '/team/talal-frontend.jpg',
},
  {
  name: 'Seemab Jadoon',
  role: '3D Visualization Engineer',
  focus: 'Three.js · WebGL · 3D Farm Visualization',
  bio: 'Designs and develops the interactive 3D farm visualization system using Three.js and WebGL. Responsible for terrain rendering, realistic lighting, camera controls, field visualization, and performance optimization to deliver an immersive crop monitoring experience.',
  skills: [
    'Three.js',
    'WebGL',
    'GLSL Shaders',
    '3D Rendering',
    'Terrain Generation',
    'Lighting & Shadows',
    'Animation',
    'Performance Optimization'
  ],
  avatar: 'SJ',
  color: 'var(--info)',
  tasks: [
    '3D farm terrain',
    'Field visualization',
    'Camera controls',
    'Lighting & shadows',
    'WebGL rendering',
    '3D animations',
    'Performance optimization',
    'Interactive 3D environment'
  ],
  img: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&h=120&fit=crop&auto=format',
},
 {
  name: 'Fazal -E- Rabbi Abbasi',

  role: 'Lead Backend & AI Engineer',

  focus: 'FastAPI · AI · Computer Vision · Cloud',

  bio: 'Lead developer of the AgriScan 3D backend and AI infrastructure. Responsible for designing scalable FastAPI REST APIs, implementing secure JWT authentication and role-based authorization, designing MongoDB Atlas databases, developing the AI processing pipeline, integrating computer vision for crop disease detection, performing NDVI vegetation analysis, training and deploying YOLOv8 models, building the RAG Disease Advisor chatbot (knowledge base, embeddings, Gemini LLM, Urdu/English support), generating automated PDF reports, integrating AWS S3 cloud storage, enabling drone image processing, supporting 3D crop visualization, and deploying the complete backend infrastructure for production.',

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
    'Knowledge Base & Embeddings',
    'LLM Integration (Gemini)',
    'Urdu/English Advisor Localization',
    'Backend Deployment',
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
          <img
            src={member.img}
            alt={member.name}
            className="w-full h-full object-cover"
            loading="lazy"
            decoding="async"
            onError={e => { e.target.style.display = 'none' }}
          />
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
        className="section-head"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-50px' }}
        transition={{ duration: 0.6 }}
      >
        <span className="eyebrow">The Team</span>
        <h2 className="section-title">Built by 3 specialists</h2>
        <p className="section-lead">
          Frontend, 3D visualization, and AI backend — each role engineered to make AgriScan 3D production-ready from day one.
        </p>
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