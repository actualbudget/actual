import { captureException } from '#platform/exceptions';
import { logger } from '#platform/server/log';
import { APIError } from '#server/errors';
import { isMutating, runHandler } from '#server/mutators';

import { postErrorReply } from './errors';
import type * as T from './index-types';

function getParentPort() {
  const { parentPort } = process;
  if (!parentPort) {
    throw new Error('The server must run in an Electron utility process');
  }
  return parentPort;
}

export const init: T.Init = function (_socketName, handlers) {
  const parentPort = getParentPort();

  parentPort.on('message', ({ data }) => {
    const { id, name, args, undoTag, catchErrors }: T.HandlerRequest = data;

    if (handlers[name]) {
      runHandler(handlers[name], args, { undoTag, name }).then(
        result => {
          parentPort.postMessage({
            type: 'reply',
            id,
            result: catchErrors ? { data: result, error: null } : result,
            mutated:
              isMutating(handlers[name]) && name !== 'undo' && name !== 'redo',
            undoTag,
          });
        },
        nativeError => {
          const error = postErrorReply(
            message => parentPort.postMessage(message),
            { id, name, catchErrors },
            nativeError,
          );

          if (error.type === 'ServerError' && name !== 'api/load-budget') {
            captureException(nativeError);
          }

          // A pending precision change blocks edits on purpose; the client
          // offers its retry dialog instead of a generic error.
          if (
            !catchErrors &&
            nativeError?.message !== 'amount-encoding-transition-pending'
          ) {
            // Notify the frontend that something bad happend
            send('server-error');
          }
        },
      );
    } else {
      logger.error('Unknown server method: ' + name);
      captureException(new Error('Unknown server method: ' + name));
      const unknownMethodError = APIError('Unknown server method: ' + name);

      if (catchErrors) {
        parentPort.postMessage({
          type: 'reply',
          id,
          result: { error: unknownMethodError, data: null },
        });
      } else {
        parentPort.postMessage({
          type: 'error',
          id,
          error: unknownMethodError,
        });
      }
    }
  });
};

export const getNumClients: T.GetNumClients = function () {
  return 0;
};

export const send: T.Send = function (name, args) {
  getParentPort().postMessage({ type: 'push', name, args });
};

export const resetEvents: T.ResetEvents = function () {
  // resetEvents is used in tests to mock the server
};
