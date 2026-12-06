import { respond, type WorkerRequest } from './importClient';

const scope = self as unknown as {
  onmessage: (event: MessageEvent<WorkerRequest>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (event) => {
  void respond(event.data).then((reply) => scope.postMessage(reply));
};
