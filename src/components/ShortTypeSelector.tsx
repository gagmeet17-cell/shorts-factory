"use client";

import { shortTypes, type ShortType } from "@/lib/types";

const labels: Record<ShortType, string> = {
  hook: "Hook Short",
  beatDrop: "Beat Drop Short",
  lyric: "Lyric Short",
  character: "Character / Artist Short",
  commentBait: "Comment Bait Short",
};

export function ShortTypeSelector({
  value,
  onChange,
}: {
  value: ShortType[];
  onChange: (value: ShortType[]) => void;
}) {
  function toggle(type: ShortType) {
    if (value.includes(type)) {
      const next = value.filter((item) => item !== type);
      onChange(next.length ? next : value);
      return;
    }

    onChange([...value, type]);
  }

  return (
    <fieldset className="field">
      <legend>Short types</legend>
      <div className="checkGrid">
        {shortTypes.map((type) => (
          <label className="check" key={type}>
            <input
              type="checkbox"
              checked={value.includes(type)}
              onChange={() => toggle(type)}
            />
            <span>{labels[type]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
