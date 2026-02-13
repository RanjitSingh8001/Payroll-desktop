import { ChevronLeft, ChevronRight } from 'lucide-react';
import { format, addMonths, subMonths, parse } from 'date-fns';
import { cn } from '@/utils/cn';

interface MonthPickerProps {
  value: string; // YYYY-MM format
  onChange: (value: string) => void;
  className?: string;
}

export function MonthPicker({ value, onChange, className }: MonthPickerProps) {
  const date = parse(value, 'yyyy-MM', new Date());
  
  const handlePrev = () => {
    onChange(format(subMonths(date, 1), 'yyyy-MM'));
  };
  
  const handleNext = () => {
    onChange(format(addMonths(date, 1), 'yyyy-MM'));
  };
  
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <button
        onClick={handlePrev}
        className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
      >
        <ChevronLeft size={20} />
      </button>
      <div className="px-4 py-2 font-semibold text-gray-800 min-w-[160px] text-center bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg">
        {format(date, 'MMMM yyyy')}
      </div>
      <button
        onClick={handleNext}
        className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
