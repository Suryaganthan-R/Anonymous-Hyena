import nodemailer from 'nodemailer'

const day = 24 * 60 * 60 * 1000
const staffRoles = ['manager', 'admin', 'superadmin']
let testTransport
let configured

/** Replaces the SMTP connection in tests. Pass undefined to restore it. */
export const setMailTransport = (transport) => { testTransport = transport }

const getTransport = () => {
  if (testTransport) return testTransport
  const url = process.env.SMTP_URL?.trim()
  if (!url || !process.env.MAIL_FROM?.trim()) return null
  if (configured?.url !== url) {
    configured = { url, transport: nodemailer.createTransport({ url, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 }) }
  }
  return configured.transport
}

const appUrl = () => process.env.APP_URL || 'http://localhost:5173'

/*
 * Each recipient gets a separate message, so addresses are not shared. A failure
 * is logged and never reaches the person whose action caused the email.
 */
const deliver = async (transport, recipients, subject, text) => {
  await Promise.all(recipients.map(async (to) => {
    try {
      await transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text })
    } catch (cause) {
      console.error('Could not send an email alert:', cause.message)
    }
  }))
}

// An alert must never fail the request that caused it, for example over a malformed SMTP_URL.
const alert = async (send) => {
  try {
    const transport = getTransport()
    if (transport) await send(transport)
  } catch (cause) {
    console.error('Could not send an email alert:', cause.message)
  }
}

/** Tells a project owner that someone is interested, at most once a day for each person. */
export const emailInterestAlert = (database, { owner, project, personName, personId }) => alert(async (transport) => {
  if (!database.claimEmail(`interest:${project.id}:${personId}`, day)) return
  await deliver(transport, [owner.contactEmail || owner.email],
    `Someone is interested in contributing to ${project.name}`,
    `${personName} is interested in contributing to your project "${project.name}".\n\nSign in to see their details:\n${appUrl()}/#/projects/${encodeURIComponent(project.id)}\n`)
})

/** Tells staff that a submission is waiting, at most once a day for each repository. */
export const emailSubmissionAlert = (database, { submitterName, repositoryName, repoUrl }) => alert(async (transport) => {
  if (!database.claimEmail(`submission:${repoUrl.toLowerCase()}`, day)) return
  const recipients = database.listUsers().filter((user) => staffRoles.includes(user.role)).map((user) => user.contactEmail || user.email)
  await deliver(transport, recipients,
    `New project waiting for review: ${repositoryName}`,
    `${submitterName} submitted "${repositoryName}" for review.\n${repoUrl}\n\nOpen the staff workspace:\n${appUrl()}/admin\n`)
})
