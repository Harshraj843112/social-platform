// Real 1:1 media for a call — native WebRTC, peer-to-peer, no media server.
//
// The server stays authoritative for call state + billing; this module only
// carries the audio/video. Signalling (SDP offer/answer + ICE candidates) is
// relayed over the existing Socket.IO connection (`rtc:*` events), and the media
// itself flows directly between the two browsers, encrypted (DTLS-SRTP) — it
// never touches our server. Free public STUN is enough for most 1:1 networks; a
// TURN relay can be added later for strict-NAT cases without touching callers.
//
// One call at a time (mirrors the call store). start() is idempotent; stop()
// fully releases the camera/mic and tears down the peer connection.

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

let pc = null;
let socket = null;
let localStream = null;
let remoteStream = null;
let ctx = null; // { callId, peerId } of the call whose signals we accept
const pendingIce = []; // ICE that arrived before the remote description was set

// The caller creates the offer; the callee answers. Both add their tracks first.
export async function startMedia({ callId, peerId, role, type, socket: sock, onRemoteStream, onError }) {
  if (pc) return; // already running for this call
  ctx = { callId, peerId };
  socket = sock;

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === 'VIDEO',
    });
  } catch {
    onError?.(
      type === 'VIDEO'
        ? 'Camera/mic permission is needed for a video call.'
        : 'Microphone permission is needed for the call.',
    );
    return;
  }

  pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  remoteStream = new MediaStream();

  for (const track of localStream.getTracks()) pc.addTrack(track, localStream);

  pc.ontrack = (event) => {
    for (const track of event.streams[0]?.getTracks() ?? []) {
      if (!remoteStream.getTracks().includes(track)) remoteStream.addTrack(track);
    }
    onRemoteStream?.(remoteStream);
  };

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('rtc:ice', { toUserId: peerId, callId, candidate: event.candidate });
    }
  };

  socket.on('rtc:offer', onOffer);
  socket.on('rtc:answer', onAnswer);
  socket.on('rtc:ice', onIce);

  if (role === 'caller') {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('rtc:offer', { toUserId: peerId, callId, sdp: offer });
  }

  return { localStream };
}

function mine(payload) {
  // Only act on signals from the other party in THIS call (ignore spoofed/stale).
  return pc && ctx && payload?.from === ctx.peerId && payload?.callId === ctx.callId;
}

async function onOffer(payload) {
  if (!mine(payload) || !payload.sdp) return;
  await pc.setRemoteDescription(payload.sdp);
  await drainIce();
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  socket.emit('rtc:answer', { toUserId: ctx.peerId, callId: ctx.callId, sdp: answer });
}

async function onAnswer(payload) {
  if (!mine(payload) || !payload.sdp) return;
  await pc.setRemoteDescription(payload.sdp);
  await drainIce();
}

async function onIce(payload) {
  if (!mine(payload) || !payload.candidate) return;
  if (!pc.remoteDescription) {
    pendingIce.push(payload.candidate); // buffer until we have the remote description
    return;
  }
  try {
    await pc.addIceCandidate(payload.candidate);
  } catch {
    // A failed candidate is non-fatal; others still establish the connection.
  }
}

async function drainIce() {
  while (pendingIce.length) {
    try {
      await pc.addIceCandidate(pendingIce.shift());
    } catch {
      // ignore a single bad candidate
    }
  }
}

// Toggle the local mic/camera. Returns the new enabled state (or null if absent).
export function setMicEnabled(enabled) {
  const track = localStream?.getAudioTracks()[0];
  if (!track) return null;
  track.enabled = enabled;
  return track.enabled;
}

export function setCameraEnabled(enabled) {
  const track = localStream?.getVideoTracks()[0];
  if (!track) return null;
  track.enabled = enabled;
  return track.enabled;
}

export function hasLocalVideo() {
  return Boolean(localStream?.getVideoTracks().length);
}

export function stopMedia() {
  if (socket) {
    socket.off('rtc:offer', onOffer);
    socket.off('rtc:answer', onAnswer);
    socket.off('rtc:ice', onIce);
  }
  if (pc) {
    pc.ontrack = null;
    pc.onicecandidate = null;
    try {
      pc.close();
    } catch {
      // already closed
    }
  }
  for (const track of localStream?.getTracks() ?? []) track.stop(); // release camera/mic
  pc = null;
  socket = null;
  localStream = null;
  remoteStream = null;
  ctx = null;
  pendingIce.length = 0;
}
