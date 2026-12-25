import { distanceMetres, formatDistance } from '@aquaecho/core';
import { outboxFor, useProfile, useQueued } from './data';
import { Button, ErrorText, Heading, Stack, Text, confirm, dayName } from './ui';

/** Swims saved on this phone that the server does not have yet. */
export function WaitingSwims() {
  const { uid, units } = useProfile();
  const queued = useQueued(uid);
  if (!queued.length) return null;
  return (
    <Stack>
      <Heading>Waiting to upload</Heading>
      <Text>Saved on this phone. They upload by themselves when you are online.</Text>
      {queued.map(({ id, swim, problem }) => {
        const name = `${dayName(swim.localDate)}, ${formatDistance(distanceMetres(swim.pool, swim.lengths.length), units)}`;
        return (
          <Stack key={id}>
            <Text weight="bold">{name}</Text>
            {problem && <>
              <ErrorText>This swim was not accepted: {problem}</ErrorText>
              <Button quiet title="Discard swim" label={`Discard swim: ${name}`} onPress={() =>
                confirm('Discard this swim?', 'It is only on this phone and cannot be recovered.', 'Discard swim', () => void outboxFor(uid).discard(id))} />
            </>}
          </Stack>
        );
      })}
    </Stack>
  );
}
