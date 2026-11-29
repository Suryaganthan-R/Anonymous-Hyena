/*
 * From Uiverse.io by Yaya12085 - https://uiverse.io/Yaya12085/grumpy-fox-39
 * MIT License, Copyright (c) Yaya12085 (Yaya Mohamed)
 */
import { useLayoutEffect, useRef, useState } from 'react'
import './SignOutDialog.css'

/** Asks for confirmation before signing out. Escape or a backdrop click cancels. */
function SignOutDialog({ onConfirm, onCancel }) {
  const dialogRef = useRef(null)
  const cancelRef = useRef(null)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')

  // A layout effect closes the dialog while it is still in the page, so focus returns to the opener.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    // Start on the safe choice, so pressing Enter by habit does not sign out.
    cancelRef.current.focus()
    return () => dialog.close()
  }, [])

  const confirm = async () => {
    setSigningOut(true)
    setError('')
    try {
      await onConfirm()
    } catch {
      setError('Could not sign out. Please try again.')
      setSigningOut(false)
    }
  }

  const cancel = () => {
    if (!signingOut) onCancel()
  }

  return (
    <dialog
      ref={dialogRef}
      className="signout-card"
      aria-labelledby="signout-title"
      aria-describedby="signout-message"
      onCancel={(event) => { event.preventDefault(); cancel() }}
      // The browser can close a dialog on its own; a late event from a reopened one is ignored.
      onClose={() => { if (!dialogRef.current?.open) onCancel() }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault() // otherwise the click moves focus away from the opener
        cancel()
      }}
    >
      <div className="signout-body">
        <div className="signout-image">
          <svg aria-hidden="true" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" fill="none">
            <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        </div>
        <div className="signout-content">
          <span id="signout-title" className="signout-title">Sign out</span>
          <p id="signout-message" className="signout-message">Are you sure you want to sign out? You will need to sign in with Google again to use your account.</p>
          {error && <p className="signout-message signout-error" role="alert">{error}</p>}
        </div>
        <div className="signout-actions">
          <button type="button" className="signout-confirm" disabled={signingOut} onClick={confirm}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
          <button ref={cancelRef} type="button" className="signout-cancel" disabled={signingOut} onClick={cancel}>Cancel</button>
        </div>
      </div>
    </dialog>
  )
}

export default SignOutDialog
