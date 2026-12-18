import React from 'react';

const TECH_CATEGORIES = [
  { label: 'Artificial Intelligence', filter: 'AI/ML', tag: 'GenAI & LLMs' },
  { label: 'Machine Learning', filter: 'AI/ML', tag: 'Deep Learning & NLP' },
  { label: 'Web Development', filter: 'Web Development', tag: 'React, Next.js & APIs' },
  { label: 'App Development', filter: 'App Development', tag: 'Android, iOS & Flutter' },
  { label: 'Data Science', filter: 'Data Science', tag: 'Analytics & Pipelines' },
  { label: 'Cybersecurity', filter: 'Cybersecurity', tag: 'CTF & AppSec' },
  { label: 'Blockchain', filter: 'Blockchain', tag: 'Web3 & Smart Contracts' },
  { label: 'Cloud Computing', filter: 'Cloud', tag: 'AWS, GCP & DevOps' },
  { label: 'Open Source', filter: 'Open Source', tag: 'FOSS Contributions' },
  { label: 'IoT & Hardware', filter: 'IoT', tag: 'Embedded Systems' },
];

export default function TechCategoriesSection({ activeDomain, onSelectCategory }) {
  return (
    <section id="technologies" className="scroll-mt-20 border-b border-[#293047] py-12">
      <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#6366F1]">
            03 · Domains
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Browse by Engineering Track
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Filter upcoming hackathons by technical specialization.
          </p>
        </div>
        {activeDomain && activeDomain !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectCategory(activeDomain)}
            className="self-start text-xs font-semibold text-[#6366F1] hover:underline sm:self-auto"
          >
            Clear active track ({activeDomain})
          </button>
        )}
      </div>

      {/* Segmented hairline index instead of repetitive bouncy icon boxes */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#293047] overflow-hidden rounded-xl border border-[#293047] bg-[#111827] sm:grid-cols-5">
        {TECH_CATEGORIES.map((cat) => {
          const isSelected = activeDomain === cat.filter;
          return (
            <button
              key={cat.label}
              type="button"
              onClick={() => {
                onSelectCategory(cat.filter);
                document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
              }}
              aria-pressed={isSelected}
              className={`group flex flex-col items-start px-4 py-3.5 text-left transition-colors ${
                isSelected
                  ? 'bg-[#6366F1]/15 text-[#F8FAFC]'
                  : 'bg-[#171E30]/60 hover:bg-[#202A40]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#F8FAFC]">{cat.label}</span>
                {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-[#6366F1]" />}
              </div>
              <span className="mt-0.5 text-[11px] text-[#94A3B8]">{cat.tag}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
