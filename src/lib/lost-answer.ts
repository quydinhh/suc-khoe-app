import { unstable_rethrow } from "next/navigation";
import { explainFailure } from "@/lib/sign-in-again";

const LOST_ANSWER = "Chưa lưu được. Kiểm tra mạng rồi bấm lại.";
const PAUSE_MS = 800;

/**
 * For `useActionState`: a save whose answer never arrives, or arrives cut off,
 * would otherwise replace the screen with an error page and drop the entered
 * values, although the server may well have saved. It is sent once more, so the
 * action must be safe to repeat; after that the form stays and says so.
 */
export function withRetry<State extends { errors: string[] }>(
  action: (state: State, data: FormData) => Promise<State>,
): (state: State, data: FormData) => Promise<State> {
  return async (state, data) => {
    try {
      return await action(state, data);
    } catch (error) {
      // A redirect also arrives as an error, and is the answer to a good save.
      unstable_rethrow(error);
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    try {
      return await action(state, data);
    } catch (error) {
      unstable_rethrow(error);
      return { ...state, errors: [explainFailure(error, LOST_ANSWER)] };
    }
  };
}
