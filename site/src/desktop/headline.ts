// The word in the headline has a window, as apps have one over the taskbar.
import "./headline.css";
import { $ } from "../lib/dom";

const CODE = `<i>fn</i> change_sign(s: <b>str</b>) -&gt; <b>str</b> {
    <i>if</i> s.starts_with(<u>"-"</u>) {
        <i>return</i> s[1..s.len()].clone()
    }
    <u>"-$s"</u>
}`;
const DROP =
  '<svg viewBox="0 0 16 16"><path fill="currentColor" stroke="none" d="M8 1.5c2.2 3.2 4.5 5.6 4.5 8.4a4.5 4.5 0 0 1-9 0C3.5 7.1 5.8 4.7 8 1.5Z"/></svg>';

const word = $<HTMLAnchorElement>("#blood");
word.insertAdjacentHTML(
  "afterend",
  `<a class="peek" href="${word.href}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><span>${DROP}Blood: a stupidly fast language for building anything</span><code>${CODE}</code></a>`,
);
