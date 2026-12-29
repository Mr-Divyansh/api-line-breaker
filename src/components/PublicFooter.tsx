import { ArrowUpRight } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PwaInstallButton } from './PwaControls';
import { PROJECT_LINKS } from '../data/projectInfo';
import type { AppView } from '../lib/format';

interface PublicFooterProps {
  onNavigate: (view: AppView) => void;
  onEmergencyClick?: () => void;
}

export function PublicFooter({ onNavigate, onEmergencyClick }: PublicFooterProps) {
  return (
    <footer className="bg-[#071020] text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <BrandLogo size="md" inverted />
            <p className="text-sm font-medium text-[#93C5FD]">
              Break the Queue. Not the Patient&rsquo;s Time.
            </p>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed max-w-sm">
              Digital OPD tokens, QR check-in, live queue tracking, and multi-floor indoor navigation built by Team API Devs for OpenVerse &rsquo;26.
            </p>
            <div className="pt-1">
              <PwaInstallButton variant="footer" />
            </div>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">Quick Links</h3>
            <ul className="space-y-2.5 text-sm text-white/70">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-white transition-colors cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('find-place')} className="hover:text-white transition-colors cursor-pointer">
                  Find Place
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('track')} className="hover:text-white transition-colors cursor-pointer">
                  Track Token
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="hover:text-white transition-colors cursor-pointer">
                  About
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('developer')} className="hover:text-white transition-colors cursor-pointer">
                  Developer Profile
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('login')} className="hover:text-white transition-colors cursor-pointer">
                  Staff Login
                </button>
              </li>
            </ul>
          </div>

          {/* Emergency, Repository & Notice */}
          <div className="md:col-span-4 space-y-4">
            <div className="space-y-2">
              <h3 className="font-display text-sm font-semibold text-white">Project &amp; Emergency</h3>
              <p className="text-sm text-white/75">
                For immediate emergencies, call{' '}
                {onEmergencyClick ? (
                  <button
                    type="button"
                    onClick={onEmergencyClick}
                    className="font-mono font-semibold text-[#FCA5A5] hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    112
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('emergency')}
                    className="font-mono font-semibold text-[#FCA5A5] hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    112
                  </button>
                )}
                .
              </p>
              <div className="pt-1 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#93C5FD]">
                <a
                  href={PROJECT_LINKS.githubRepo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  Source on GitHub
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
                <a
                  href={PROJECT_LINKS.githubProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                >
                  @Mr-Divyansh
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#FDBA74]">Demo Notice</p>
              <p className="text-xs text-white/65 leading-relaxed">
                Sample queue numbers are shown for demonstration purposes. This site is not connected to a live hospital system.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-4 text-xs text-white/55 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <span>&copy; {new Date().getFullYear()} API Line Breaker &middot; Built by API Devs</span>
          <span>OpenVerse &rsquo;26 Prototype &middot; Sample Data</span>
        </div>
      </div>
    </footer>
  );
}
