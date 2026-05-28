import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ChevronsUpDown } from 'lucide-react';

interface MultiSelectFilterProps {
  label: string;
  allLabel: string;
  options: string[];
  selected: string[];
  onSelectionChange: (selected: string[]) => void;
  width?: string;
}

export function MultiSelectFilter({
  label,
  allLabel,
  options,
  selected,
  onSelectionChange,
  width = 'w-[240px]',
}: MultiSelectFilterProps) {
  const allSelected = selected.length === options.length;

  const toggleAll = () => {
    onSelectionChange(allSelected ? [] : [...options]);
  };

  const toggle = (item: string) => {
    onSelectionChange(
      selected.includes(item)
        ? selected.filter(s => s !== item)
        : [...selected, item]
    );
  };

  const displayText =
    selected.length === 0 || allSelected
      ? allLabel
      : selected.length === 1
        ? selected[0]
        : `${selected.length} selecionados`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className={`${width} justify-between bg-background font-normal text-left truncate`}>
          <span className="truncate">{displayText}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={`${width} p-2 max-h-[300px] overflow-y-auto`} align="end">
        <div className="space-y-1">
          <div
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent cursor-pointer"
            onClick={toggleAll}
          >
            <Checkbox checked={allSelected} className="pointer-events-none" aria-label={allLabel} />
            <span>{allLabel}</span>
          </div>
          <div className="border-t border-border my-1" />
          {options.map(item => (
            <div
              key={item}
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent cursor-pointer"
              onClick={() => toggle(item)}
            >
              <Checkbox checked={selected.includes(item)} className="pointer-events-none" aria-label={item} />
              <span className="truncate">{item}</span>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
