import { NameForm } from '../components/NameForm';
import { useStoreActions } from '../data/store';

interface Props {
  /** Starting value when editing an existing name. */
  initialName?: string;
  title?: string;
  onDone?: () => void;
  onCancel?: () => void;
}

/** Changing your display name from the profile, or picking one if it's missing. */
export function DisplayName({ initialName, title = 'What should we call you?', onDone, onCancel }: Props) {
  const { setDisplayName } = useStoreActions();
  return (
    <NameForm
      title={title}
      lede="This is how you show up on your groups’ leaderboards."
      submitLabel="Save"
      busyLabel="Saving…"
      initialName={initialName}
      save={setDisplayName}
      onDone={onDone}
      onCancel={onCancel}
    />
  );
}
