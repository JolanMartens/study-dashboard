import { isDemo } from "./env";
import { createDemoBackend } from "./demo";
import { createFirebaseBackend } from "./firebase";
import type { Backend } from "./types";

let backend: Backend | null = null;

/** The app's single backend: Firebase, or the in-browser demo. Browser only. */
export function getBackend(): Backend {
  if (!backend) backend = isDemo ? createDemoBackend() : createFirebaseBackend();
  return backend;
}

export { isPublicRoom } from "./types";
export type {
  AppUser,
  Backend,
  PublicProfile,
  RoomMember,
  RoomStatus,
  LiveTime,
  Row,
  SharedCourse,
  StudyRoom,
  TableName,
  WriteOp,
} from "./types";
