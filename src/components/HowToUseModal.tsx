import {
  Camera,
  HelpCircle,
  Lamp,
  MousePointer,
  Sprout,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import React, { useEffect } from 'react';

interface HowToUseModalProps {
  open: boolean;
  onClose: () => void;
}

export const HowToUseModal: React.FC<HowToUseModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const sections = [
    {
      icon: <MousePointer className="w-4 h-4 text-[#8cc29b]" />,
      title: '01. Orbit & Inspect',
      items: [
        'Drag anywhere outside a specimen to smoothly orbit around the glass terrarium.',
        'Scroll or pinch to zoom in for macro close-ups of moss capsules and fern fronds.',
        'Use the top-right Hero, Macro, Top, and Low buttons to glide between studio camera angles.',
      ],
    },
    {
      icon: <Sprout className="w-4 h-4 text-[#8cc29b]" />,
      title: '02. Plant & Arrange Specimens',
      items: [
        'Choose Fern, Moss, Stone, Driftwood, or Mushroom in the Arrange tab, pick one of 3 styles, and click the soil bed to plant.',
        'Switch to Select / Move to click any specimen, drag it across the sculpted soil, or adjust its size, rotation, and style.',
        'Use Scatter Garden to generate a balanced botanical layout, or Undo / Redo to step backward and forward.',
      ],
    },
    {
      icon: <Sun className="w-4 h-4 text-[#e6c17a]" />,
      title: '03. Time, Mist, Rain & Fireflies',
      items: [
        'Live Clock tracks your local time continuously and automatically shifts between Daylight and Night—or choose 24h Cycle (or scrub Time of Day) to watch the sun and moon move without stopping.',
        'Dial up Mist for swirling volumetric haze and glass condensation, or Gentle Rain for falling droplets, wet sheen, and soil ripples.',
        'Toggle Fireflies & Spores On to release fluttering golden fireflies and rising cyan-emerald bioluminescent spores inside the glass during evening and night hours.',
      ],
    },
    {
      icon: <Lamp className="w-4 h-4 text-[#c9a96e]" />,
      title: '04. Vessels, Lighting & Soundscape',
      items: [
        'Switch between the Bell Jar, octagonal Wardian House, and open Bonsai Bowl in Lighting & Glass.',
        'Adjust the interior grow-lamp intensity and color tint, change the studio backdrop, or enable Turntable for slow display rotation.',
        'Turn on Audio to hear procedural rain droplets, forest breeze, creek trickle, and woodland birds or night chimes.',
      ],
    },
    {
      icon: <Camera className="w-4 h-4 text-[#c9a96e]" />,
      title: '05. Export Wallpapers',
      items: [
        'Open the Export tab, choose 1080p HD, 1440p QHD, 4K UHD, Ultrawide, or Portrait 9:16, and click Capture & Download.',
        'Selection rings and placement reticles are hidden automatically during export for a clean studio photograph.',
      ],
    },
    {
      icon: <Sprout className="w-4 h-4 text-[#8cc29b]" />,
      title: '06. Procedural Growth Simulation',
      items: [
        'Open the Growth tab and activate Growth Simulation to watch your ecosystem evolve over 12 simulated weeks.',
        'Fern fiddleheads uncoil into arching fronds, moss cushions expand with fresh sprouts and spore stalks, and creeping vines twine across driftwood and soil.',
        'Scrub any week from 0 to 12, pause to inspect a young sprout, or adjust growth pace between 0.5x, 1x, and 2.5x.',
      ],
    },
  ];

  const shortcuts = [
    ['H', 'Toggle Zen View (Hide / Show Dock)'],
    ['G / ?', 'Open or close this How-To-Use Guide'],
    ['Ctrl + Z', 'Undo last arrangement change'],
    ['Ctrl + Y', 'Redo arrangement change'],
    ['Delete', 'Remove selected specimen'],
    ['Esc', 'Return to Select mode / close modal'],
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-black/72"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-use-title"
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] overflow-y-auto dock-scroll rounded-xl bg-[#111512] border border-white/14 shadow-[0_28px_70px_rgba(0,0,0,0.72)] text-[#efeee8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#111512] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="w-5 h-5 text-[#8cc29b]" />
            <div>
              <h2 id="how-to-use-title" className="font-display text-2xl font-semibold leading-none">
                Studio Guide
              </h2>
              <p className="mt-1 text-xs text-[#98a39b]">
                How to compose, illuminate, and export your 3D glass terrarium · Created by Pishari Nakul
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-2 rounded-lg text-[#a3aea6] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="space-y-5">
            {sections.map((sec) => (
              <section key={sec.title} className="pb-4 border-b border-white/8 last:border-b-0 last:pb-0">
                <div className="flex items-center gap-2 mb-2">
                  {sec.icon}
                  <h3 className="text-sm font-semibold text-[#f0efe9]">{sec.title}</h3>
                </div>
                <ul className="space-y-1.5 pl-6 text-xs sm:text-[13px] leading-relaxed text-[#b9c3bc] list-disc">
                  {sec.items.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="pt-4 border-t border-white/10">
            <div className="flex items-center gap-2 mb-3">
              <Volume2 className="w-4 h-4 text-[#8cc29b]" />
              <h3 className="text-sm font-semibold text-[#f0efe9]">Keyboard Shortcuts</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
              {shortcuts.map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-1.5 border-b border-white/6"
                >
                  <span className="text-[#a9b4ac]">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[#1b221d] border border-white/12 font-mono-tabular text-[11px] text-[#e7d6b3] whitespace-nowrap">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/8">
            <span className="text-xs text-[#98a39b]">
              Created by Pishari Nakul
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2d4033] border border-[#6fa87f]/50 text-[#f3f6f1] hover:bg-[#374f3f] transition-colors cursor-pointer"
            >
              Back to Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
