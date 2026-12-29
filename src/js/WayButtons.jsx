/**
 * One way of fixing is shown with its main button; the others are offered as
 * "Other ways" buttons. Nothing looks selected: a click shows that way, and the
 * content changes only with the primary button.
 */
import { speak } from "@wordpress/a11y";
import OptionButton from "./OptionButton";

const WayButtons = ({ ways, current, onChange }) =>
  ways
    .filter((way) => way && way.value !== current)
    .map(({ value, label, icon }) => (
      <OptionButton
        key={value}
        icon={icon}
        onClick={(event) => {
          // The clicked button goes away: keep the keyboard on the new text.
          const root = event.currentTarget.closest(".bears-fix-section");
          onChange(value);
          speak(label, "polite");
          setTimeout(() => root?.querySelector(".bears-way-current")?.focus(), 0);
        }}
      >
        {label}
      </OptionButton>
    ));

export default WayButtons;
