/**
 * SessionControl Component
 *
 * Join or leave the live collaboration session of the open workspace
 */

import { useCollaborationStore } from './store'

interface SessionControlProps {
  workspaceId: string
  className?: string
}

function SessionControl({ workspaceId, className = '' }: SessionControlProps) {
  const currentSession = useCollaborationStore((state) => state.currentSession)
  const isConnected = useCollaborationStore((state) => state.isConnected)
  const connectionError = useCollaborationStore((state) => state.connectionError)
  const joinSession = useCollaborationStore((state) => state.joinSession)
  const leaveSession = useCollaborationStore((state) => state.leaveSession)
  const setConnectionError = useCollaborationStore((state) => state.setConnectionError)

  const handleLeave = () => {
    leaveSession()
    setConnectionError(null)
  }

  const errorBox = connectionError ? (
    <div
      role="alert"
      data-testid="collaboration-error"
      className="mb-3 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700"
    >
      {connectionError}
    </div>
  ) : null

  if (currentSession) {
    return (
      <div className={`bg-white rounded-lg shadow-lg p-4 ${className}`}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Collaboration Session</h3>
            <p className="text-xs text-gray-600 mt-1">Live in this workspace</p>
          </div>
          <div className="flex items-center gap-2">
            <span
              role="status"
              data-testid="collaboration-status"
              className="flex items-center gap-1 text-xs text-gray-600"
              title={isConnected ? 'Connected' : 'Disconnected'}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}
              />
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>

        <div className="text-xs text-gray-600 mb-3">
          {currentSession.userCount} user{currentSession.userCount !== 1 ? 's' : ''} in session
        </div>

        {errorBox}

        <button
          onClick={handleLeave}
          className="w-full px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded transition-colors"
        >
          Leave Session
        </button>
      </div>
    )
  }

  return (
    <div className={`bg-white rounded-lg shadow-lg p-4 ${className}`}>
      <h3 className="text-sm font-semibold text-gray-900 mb-3">Collaboration</h3>
      <p className="text-xs text-gray-600 mb-4">
        Join this workspace&apos;s session to see where others are looking, in real time
      </p>
      {errorBox}
      <button
        onClick={() => joinSession(workspaceId)}
        className="w-full px-3 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded transition-colors"
      >
        Join Session
      </button>
    </div>
  )
}

export default SessionControl
