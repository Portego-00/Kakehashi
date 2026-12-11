import type { RadicalMatchData } from "../search";
import styles from "../subjects.module.css";
import { SubjectCharacter } from "./SubjectCharacter";

export function RadicalMatch({ match }: { match?: RadicalMatchData }) {
  if (!match) return null;
  return (
    <SubjectCharacter
      className={styles.radicalMatch}
      subject={match.radical}
      role="img"
      aria-label={match.label}
      title={match.label}
      imageSize="1rem"
      imageTone="light"
      fallbackText={match.radical.data.meanings[0]?.meaning.charAt(0)}
    />
  );
}
