'use client';

/** The timer's "Billable" checkbox (Time.html), shared by the card and the start dialog. */
export function BillableToggle({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="size-[18px] cursor-pointer accent-mint"
      />
      Billable
    </label>
  );
}
