import { useEffect, useState } from 'react'
import { requestJson } from './api'

/** Repository figures and README for one project. */
export const useInsights = (projectId) => {
  const [result, setResult] = useState({ loading: true, stats: null, readme: null })

  useEffect(() => {
    let cancelled = false
    requestJson(`/api/projects/${encodeURIComponent(projectId)}/insights`)
      .then((insights) => { if (!cancelled) setResult({ loading: false, ...insights }) })
      .catch(() => { if (!cancelled) setResult({ loading: false, stats: null, readme: null }) })
    return () => { cancelled = true }
  }, [projectId])

  return result
}
