import React, { useState } from 'react'
import type { ClaudeAccount } from '../../../shared/types'
import { useProjectStore } from '../../stores/projectStore'
import { Button, Card, ConfirmDialog, IconButton, PageHeader, SettingRow } from '../ui'
import { PlusIcon, TrashIcon } from '../ui/icons'
import { AddAccountDialog, LoginDialog } from './AccountDialogs'
import { DEFAULT_ACCOUNT, useAccountStatuses } from './useAccountStatuses'

export function AccountSettings() {
  const { projects, claudeAccounts, saveAccounts, updateProject } = useProjectStore()
  const { statuses, refresh } = useAccountStatuses(claudeAccounts)
  const [adding, setAdding] = useState(false)
  const [loggingIn, setLoggingIn] = useState<ClaudeAccount | null>(null)
  const [removing, setRemoving] = useState<ClaudeAccount | null>(null)

  const usedBy = (account: ClaudeAccount) =>
    projects.filter((p) => (claudeAccounts.some((a) => a.id === p.claudeAccountId) ? p.claudeAccountId : '') === account.id)

  const remove = async (account: ClaudeAccount) => {
    for (const p of projects) {
      if (p.claudeAccountId === account.id) await updateProject({ ...p, claudeAccountId: undefined })
    }
    await saveAccounts(claudeAccounts.filter((a) => a.id !== account.id))
  }

  return (
    <>
      <PageHeader
        title="Accounts"
        description="Claude logins that projects can use. Choose a project's account under New session defaults."
        actions={
          <Button icon={PlusIcon} onClick={() => setAdding(true)}>
            Add account
          </Button>
        }
      />
      <Card>
        {[DEFAULT_ACCOUNT, ...claudeAccounts].map((account) => {
          const status = statuses[account.id]
          const names = usedBy(account).map((p) => p.name)
          return (
            <SettingRow
              key={account.id}
              label={account.label}
              description={
                <>
                  <span className="font-mono">{account.configDir}</span>
                  {names.length > 0 ? <span className="block">Used by {names.join(', ')}</span> : null}
                </>
              }
            >
              <span className="flex items-center gap-2">
                {status?.email ? (
                  <span className="text-right text-sm text-text-muted">
                    {status.email}
                    {status.orgName ? <span className="block text-xs">{status.orgName}</span> : null}
                  </span>
                ) : status ? (
                  <>
                    <span className="text-sm text-text-muted">Not logged in</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Log in to ${account.label}`}
                      onClick={() => setLoggingIn(account)}
                    >
                      Log in
                    </Button>
                  </>
                ) : null}
                {account.id ? (
                  <IconButton label={`Remove ${account.label}`} onClick={() => setRemoving(account)}>
                    <TrashIcon />
                  </IconButton>
                ) : claudeAccounts.length > 0 ? (
                  <span aria-hidden="true" className="w-6" />
                ) : null}
              </span>
            </SettingRow>
          )
        })}
      </Card>

      {adding ? (
        <AddAccountDialog
          onClose={() => setAdding(false)}
          onSave={(account) => {
            setAdding(false)
            setLoggingIn(account)
            void saveAccounts([...claudeAccounts, account])
          }}
        />
      ) : null}
      {loggingIn ? (
        <LoginDialog
          account={loggingIn}
          onClose={() => {
            setLoggingIn(null)
            refresh()
          }}
        />
      ) : null}
      <ConfirmDialog
        open={!!removing}
        action="Remove account"
        onConfirm={() => {
          if (removing) void remove(removing)
        }}
        onClose={() => setRemoving(null)}
      >
        Projects using {removing?.label} go back to the default account. Its login stays in{' '}
        <span className="font-mono">{removing?.configDir}</span>.
      </ConfirmDialog>
    </>
  )
}
