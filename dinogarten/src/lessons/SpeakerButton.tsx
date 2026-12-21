import { Icon } from '../Icon'
import './SpeakerButton.css'

// The speaker button that says the question again. It is drawn by the page's `.again` style.
// A lesson uses it as: <SpeakerButton disabled={locked} onClick={() => say(dinosaur, question.ask)} />

export function SpeakerButton({
  onClick,
  disabled = false,
  label = 'Hear it again'
}: {
  /** What to say or play again. */
  onClick: () => unknown
  /** True while the right answer is being celebrated: the speaker must not cut that short. */
  disabled?: boolean
  /** What a screen reader calls the button. */
  label?: string
}) {
  return (
    <button className="again" aria-label={label} disabled={disabled} onClick={() => void onClick()}>
      <Icon name="speaker" />
    </button>
  )
}
