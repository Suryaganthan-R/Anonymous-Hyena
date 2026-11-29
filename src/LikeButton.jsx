/*
 * From Uiverse.io by Priyanshu02020 - https://uiverse.io/Priyanshu02020/popular-puma-87
 * MIT License, Copyright (c) Priyanshu02020
 */
import { useId } from 'react'
import './LikeButton.css'

/** A heart toggle whose count slides to the next number when liked. */
function LikeButton({ liked, count, disabled, onChange }) {
  const id = useId()
  const others = count - (liked ? 1 : 0)

  return (
    <div className="hyena-like">
      <input className="hyena-like-input" id={id} type="checkbox" checked={liked} aria-label={`Like this project, ${count} ${count === 1 ? 'like' : 'likes'}`} onChange={(event) => !disabled && onChange(event.target.checked)} />
      <label className="hyena-like-label" htmlFor={id}>
        <svg className="hyena-like-icon" fillRule="nonzero" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="m11.645 20.91-.007-.003-.022-.012a15.247 15.247 0 0 1-.383-.218 25.18 25.18 0 0 1-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0 1 12 5.052 5.5 5.5 0 0 1 16.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 0 1-4.244 3.17 15.247 15.247 0 0 1-.383.219l-.022.012-.007.004-.003.001a.752.752 0 0 1-.704 0l-.003-.001Z" />
        </svg>
        <span className="hyena-like-text" aria-hidden="true">Likes</span>
      </label>
      <span className="hyena-like-count hyena-like-count-one" aria-hidden="true">{others}</span>
      <span className="hyena-like-count hyena-like-count-two" aria-hidden="true">{others + 1}</span>
    </div>
  )
}

export default LikeButton
