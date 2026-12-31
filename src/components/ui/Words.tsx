import { Fragment } from "react";
import { wordPieces } from "@/i18n/word-breaks";

/** A name that may break between its words, and only there, where the language writes them with no space (<wbr>). */
export function Words({ text, locale }: { text: string; locale: string }) {
  let start = 0;
  return wordPieces(text, locale).map((piece) => {
    const at = start;
    start += piece.length;
    return (
      <Fragment key={at}>
        {at > 0 && <wbr />}
        {piece}
      </Fragment>
    );
  });
}
