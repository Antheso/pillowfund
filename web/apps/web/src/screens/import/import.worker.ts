import { handle, type WorkerRequest } from './importClient';

const scope = self as unknown as {
  onmessage: (event: MessageEvent<WorkerRequest>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (event) => {
  void handle(event.data).then((answer) => scope.postMessage(answer));
};
