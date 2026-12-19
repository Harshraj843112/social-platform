// Media tokens. In dev there are no LiveKit credentials, so we mint a clearly
// labelled MOCK token — never a real JWT. When LIVEKIT_* env is configured later,
// this is the one place to swap in the server SDK's real token minting; callers
// (the call token endpoint) do not change.
export function mintCallToken({ room, identity }) {
  return {
    room,
    identity,
    token: `mock.${room}.${identity}`,
    mock: true, // signals the client this is a sandbox token, not a real LiveKit JWT
  };
}
