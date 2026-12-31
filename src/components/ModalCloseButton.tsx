import { X } from 'lucide-react';

interface ModalCloseButtonProps {
  onClick: () => void;
  label?: string;
}

export function ModalCloseButton({ onClick, label = 'Close dialog' }: ModalCloseButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-[#F1F4F3] hover:bg-[#E2E8E6] active:bg-[#D5DFDC] border border-[#DCE2E0] text-[#0F1D19] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5A46]"
    >
      <X className="w-5 h-5 sm:w-4 sm:h-4" strokeWidth={2.25} />
    </button>
  );
}
