import { Fragment, type ReactNode } from "react";

/**
 * Short parts in a row with a dot between them ("定員15名", "ダブルベッド7台"). Each part is one unit: it moves to the
 * next line whole, in every browser, so a count never leaves its counter ("ソファベッド1 / 台"); only a part longer
 * than the whole line wraps inside, between Japanese phrases where the browser knows them.
 */
export function Parts({ items }: { items: readonly ReactNode[] }) {
  return items.map((item, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the parts are fixed and in order
    <Fragment key={index}>
      {index > 0 && (
        <span aria-hidden="true" className="px-2 text-sand-700/50">
          ·
        </span>
      )}
      <span data-part="" className="phrase inline-block">
        {item}
      </span>
    </Fragment>
  ));
}
