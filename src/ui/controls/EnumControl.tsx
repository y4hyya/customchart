import { enumMembers, type EnumRef } from '../../registry/enums.ts';

interface EnumControlProps {
  id: string;
  enumRef: EnumRef;
  value: unknown;
  onChange: (value: number | string) => void;
}

/** A select listing the enum's member names, as they appear in the exported code. */
export function EnumControl({ id, enumRef, value, onChange }: EnumControlProps) {
  const members = enumMembers(enumRef);
  return (
    <select
      id={id}
      value={String(value)}
      onChange={(event) => {
        const member = members.find((item) => String(item.value) === event.target.value);
        if (member) onChange(member.value);
      }}
      className="h-7 w-full rounded border border-app-border bg-app-panel px-1.5 text-xs text-app-text outline-none focus:border-app-accent"
    >
      {members.map((member) => (
        <option key={member.name} value={String(member.value)}>
          {member.name}
        </option>
      ))}
    </select>
  );
}
