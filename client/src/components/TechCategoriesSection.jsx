import React from 'react';
import {
  Blocks,
  Brain,
  Cloud,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Radio,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';

const TECH_CATEGORIES = [
  { label: 'Artificial Intelligence', filter: 'AI/ML', icon: Brain, tag: 'GenAI & LLMs' },
  { label: 'Machine Learning', filter: 'AI/ML', icon: Cpu, tag: 'Deep Learning & NLP' },
  { label: 'Web Development', filter: 'Web Development', icon: Globe, tag: 'React, Next.js & APIs' },
  { label: 'App Development', filter: 'App Development', icon: Smartphone, tag: 'Android, iOS & Flutter' },
  { label: 'Data Science', filter: 'Data Science', icon: Database, tag: 'Analytics & Big Data' },
  { label: 'Cybersecurity', filter: 'Cybersecurity', icon: ShieldAlert, tag: 'CTF & AppSec' },
  { label: 'Blockchain', filter: 'Blockchain', icon: Blocks, tag: 'Web3 & Smart Contracts' },
  { label: 'Cloud Computing', filter: 'Cloud', icon: Cloud, tag: 'AWS, GCP & DevOps' },
  { label: 'Open Source', filter: 'Open Source', icon: GitBranch, tag: 'FOSS & Contributions' },
  { label: 'IoT', filter: 'IoT', icon: Radio, tag: 'Embedded & Hardware' },
];

export default function TechCategoriesSection({ activeDomain, onSelectCategory }) {
  return (
    <section id="technologies" className="scroll-mt-20 border-b border-[#293047] py-14">
      <div className="mb-8">
        <span className="inline-flex items-center rounded-full border border-[#7049F5]/30 bg-[#7049F5]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-300">
          Curated CS Domains
        </span>
        <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-3xl">
          Explore by Technology
        </h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Select a B.Tech CSE track to filter live upcoming hackathons below.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {TECH_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isSelected = activeDomain === cat.filter;
          return (
            <button
              key={cat.label}
              type="button"
              onClick={() => {
                onSelectCategory(cat.filter);
                document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className={`group flex flex-col items-start rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                isSelected
                  ? 'border-[#7049F5] bg-[#202A40] shadow-lg shadow-[#7049F5]/20'
                  : 'border-[#293047] bg-[#171E30] hover:border-[#7049F5]/55 hover:bg-[#202A40]'
              }`}
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                  isSelected
                    ? 'border-[#7049F5]/50 bg-gradient-to-br from-[#7049F5] to-[#398BFF] text-white'
                    : 'border-[#293047] bg-[#111827] text-[#398BFF] group-hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-sm font-bold text-[#F8FAFC]">{cat.label}</h3>
              <p className="mt-0.5 text-[11px] text-[#94A3B8]">{cat.tag}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
