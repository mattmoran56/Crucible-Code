export interface Project {
  id: string
  name: string
}

export interface Session {
  id: string
  name: string
  branchName?: string
  worktreePath?: string
}
