# Git & GitHub Architecture Deep Dive: DAG Internals, Interactive Rebase, Reflog & Workflow Strategy

> **Domain**: Engineering Tools, Testing & Quality (`skills/04-tools-quality/`)  
> **Priority Tier**: `Tier 3` (Core Engineering Foundation)  
> **Target Roles**: Senior Frontend Engineer, Senior Full Stack Engineer, Tech Lead, Staff Architect  
> **Resume Alignment**: *American Express* (Enterprise Monorepo Branch Protections & Release Tagging), *Convertcart* (Trunk-Based Delivery & Feature Branch CI), *Lekhan* (Git Worktree Local Sandbox & Bisect Bug Triage)

---

## 1. Header Metadata & Executive Summary

| Attribute | Specification |
| :--- | :--- |
| **Core Abstraction** | Directed Acyclic Graph (DAG), Content-Addressable Object Store (`.git/objects/`), Reflog Journal, 3-Way Merge Engine (ORT) |
| **Target Seniority** | Senior (L5) $\rightarrow$ Staff Engineer / Release Architect (L6) |
| **Storage Engine** | SHA-1 / SHA-256 Hashing, Zlib Deflated Slabs, Packfiles (`.pack`) & Index Files (`.idx`) |
| **Key Directives** | Understand the 4 core object types, preserve linear history via interactive rebase, never force push to protected branches without `--force-with-lease`, recover any dropped commit via `git reflog` |

Git is not merely a version tracking tool; it is a **content-addressable file system backed by an immutable Directed Acyclic Graph (DAG)**. Every file, directory, commit, and tag is stored as an immutable object in `.git/objects/`, keyed by the cryptographically secure hash of its content and metadata header. 

Senior and Staff engineers must understand Git's internal object model to navigate complex merge conflicts, orchestrate zero-downtime release branching strategies (Trunk-Based vs GitFlow), safely manipulate commit history via interactive rebases (`git rebase -i`), and recover from catastrophic accidental branch deletions using the reference log (`git reflog`).

---

## 2. Mental Model & Internal Architecture

### 2.1 Git's 4 Fundamental Object Types & Content-Addressable Store

Everything inside Git's database (`.git/objects/`) is one of 4 immutable object types:

```mermaid
graph TD
    subgraph CommitObject ["1. Commit Object (SHA: a1b2c3d)"]
        TreePtr["tree: 9f8e7d (Pointer to Root Tree)"]
        ParentPtr["parent: 4e3d2c (Pointer to Previous Commit DAG node)"]
        Author["author: Harsh Dave <harsh@amex.com> 1700000000"]
        Msg["message: feat(auth): add OAuth2 token refresh"]
    end

    subgraph TreeObjectRoot ["2. Tree Object (Root Directory: 9f8e7d)"]
        Blob1["100644 blob 3a4b5c (package.json)"]
        Blob2["100644 blob 7c8d9e (README.md)"]
        SubTree["040000 tree b1c2d3 (src/)"]
    end

    subgraph SubTreeObject ["3. Tree Object (Sub-directory 'src/': b1c2d3)"]
        Blob3["100644 blob f1e2d3 (index.ts)"]
        Blob4["100644 blob a9b8c7 (auth.ts)"]
    end

    subgraph BlobObjects ["4. Blob Objects (Raw Compressed File Contents)"]
        B1["Blob 3a4b5c: '{ name: \"my-app\", ... }'"]
        B2["Blob a9b8c7: 'export function login() { ... }'"]
    end

    CommitObject --> TreePtr
    TreePtr --> TreeObjectRoot
    TreeObjectRoot --> Blob1
    TreeObjectRoot --> Blob2
    TreeObjectRoot --> SubTree
    SubTree --> SubTreeObject
    SubTreeObject --> Blob3
    SubTreeObject --> Blob4
    Blob1 -.-> B1
    Blob4 -.-> B2
```

#### Object Characteristics:
1. **Blob**: Stores only the raw file contents (deflated with zlib). It stores **zero** filename, directory path, or permission metadata.
2. **Tree**: Represents a directory. Maps filenames, POSIX file permissions (`100644` standard file, `100755` executable, `040000` subdirectory), and SHA pointers to child blobs and sub-trees.
3. **Commit**: Points to a root Tree object, zero or more Parent commit hashes, author/committer timestamps, and the commit message.
4. **Annotated Tag**: A permanent pointer to a specific commit object containing a tagger name, timestamp, and GPG signature.

---

### 2.2 Git's 3 Internal Trees & The `git reset` State Machine

Git tracks state across **3 distinct architectural zones**:

```mermaid
graph LR
    WorkingTree["1. Working Directory<br/>(Physical Files on Disk)"]
    Index["2. Index / Staging Area<br/>(.git/index binary file)"]
    HeadCommit["3. HEAD Commit<br/>(Last Committed DAG Snapshot)"]

    WorkingTree -->|git add| Index
    Index -->|git commit| HeadCommit
    
    HeadCommit -.->|git reset --soft| Index
    HeadCommit -.->|git reset --mixed (default)| WorkingTree
    HeadCommit -.->|git reset --hard (DANGER: Discards uncommitted)| HeadCommit
```

| Command Mode | Moves HEAD Pointer? | Updates Index (Staging)? | Modifies Working Directory? | Safety Level |
| :--- | :--- | :--- | :--- | :--- |
| **`git reset --soft HEAD~1`** | ✅ YES (Points to previous commit) | ❌ NO (Keeps changes staged) | ❌ NO (Preserves disk files) | 🟢 Safe (Ideal for squashing commits locally) |
| **`git reset --mixed HEAD~1`** (Default) | ✅ YES | ✅ YES (Unstages changes) | ❌ NO (Keeps changes on disk as unstaged) | 🟢 Safe (Re-stage files selectively) |
| **`git reset --hard HEAD~1`** | ✅ YES | ✅ YES (Clears staging) | ⚠️ **YES (Permanently destroys local edits)** | 🔴 Dangerous (Destroys uncommitted code) |

---

### 2.3 Merge Strategies: Fast-Forward vs. 3-Way Merge vs. Interactive Rebase

```mermaid
graph TD
    subgraph FastForward ["Fast-Forward Merge (git merge --ff)"]
        FF_Main["main: C1 -> C2"]
        FF_Feat["feature: C3 -> C4"]
        FF_Result["Result: main simply moves pointer to C4 (No merge commit created)"]
    end

    subgraph ThreeWayMerge ["3-Way Merge (git merge --no-ff)"]
        M_Base["Common Ancestor: B"]
        M_Main["main: B -> M1"]
        M_Feat["feature: B -> F1"]
        M_Commit["Merge Commit: M2 (Has 2 parent pointers: M1 and F1)"]
        M_Base --> M_Main --> M_Commit
        M_Base --> M_Feat --> M_Commit
    end

    subgraph RebaseWorkflow ["Interactive Rebase (git rebase main)"]
        R_Base["Common Ancestor: B"]
        R_Main["main: B -> M1"]
        R_FeatNew["feature replayed: M1 -> F1' -> F2' (Linear history without merge commits)"]
        R_Base --> R_Main --> R_FeatNew
    end
```

---

## 3. Production Decisions & Trade-Offs

### 3.1 Branching Strategies: Trunk-Based Development vs. GitFlow

| Dimension | Trunk-Based Development | GitFlow |
| :--- | :--- | :--- |
| **Branch Lifetime** | Short-lived feature branches ($< 1-2\text{ days}$) | Long-lived branches (`develop`, `release/*`, `hotfix/*`) |
| **Merge Frequency** | Multiple times per day directly into `main` | Bi-weekly or monthly release sprints |
| **Merge Conflict Overhead** | Minimal (Frequent small merges eliminate divergence) | High ("Merge Hell" during release branch synchronization) |
| **Feature Isolation** | Managed via runtime **Feature Flags** (LaunchDarkly/PostHog) | Managed via long-lived Git branches |
| **CI/CD Alignment** | Perfect for Continuous Deployment & Automated Canaries | Suited for scheduled enterprise box-software releases |

---

## 4. Senior & Staff Interview Scenarios

### 4.1 Deep Conceptual Q&A

#### Q1: What is the difference between `git merge`, `git rebase`, and `git cherry-pick` at the DAG level?
> **Staff-Level Answer**:
> - **`git merge`**: Creates a new **Merge Commit** with two parent pointers (the current branch tip and the target branch tip). It computes a 3-way diff between the common ancestor (merge-base) and the two branch heads. It preserves historical context exactly as it happened, but creates a non-linear graph.
> - **`git rebase`**: Finds the common ancestor, takes the series of commits on the current branch, and sequentially **re-applies them on top of the target branch**. Each rebased commit receives a **brand new SHA hash** (because its parent hash and timestamp changed). It creates a clean, strictly linear commit history.
> - **`git cherry-pick <SHA>`**: Takes the patch/diff introduced by a single specific commit `<SHA>` and applies it onto the current `HEAD`, generating a new commit with the current `HEAD` as its parent.

#### Q2: What is `git reflog`, how does it differ from `git log`, and how do you recover a deleted branch?
> **Staff-Level Answer**:
> - **`git log`**: Traverses the commit DAG backwards from the current `HEAD` through parent pointers. If a branch is deleted or reset, those unreachable commits will not appear in `git log`.
> - **`git reflog` (Reference Log)**: A local-only, chronological audit journal of every single movement of the `HEAD` pointer on your local machine (commits, resets, rebases, checkouts, merges). Reflog entries are stored in `.git/logs/HEAD` and retained for 30 to 90 days before garbage collection (`git gc`).
> 
> **Branch Recovery Workflow**:
> 1. Run `git reflog` to identify the SHA of the HEAD immediately prior to deletion:
>    ```bash
>    e4a2b1c HEAD@{2}: commit: feat(checkout): complete payment integration
>    ```
> 2. Re-create the deleted branch pointer at that exact commit:
>    ```bash
>    git checkout -b recovered-feature-branch e4a2b1c
>    ```

#### Q3: What is the purpose of `--force-with-lease` over `--force`, and why is `--force` strictly prohibited in team environments?
> **Staff-Level Answer**:
> When updating a remote branch after a local rebase, a force push is required because the commit SHAs have diverged.
> - **`git push --force` (`-f`)**: Blindly overwrites the remote ref with your local ref, completely erasing any commits pushed to that remote branch by your teammates in the interim.
> - **`git push --force-with-lease`**: Acts as an atomic **Compare-And-Swap (CAS)** operation. It checks if the remote reference matches the remote tracking branch ref in your local repository (`origin/feature`). If another developer pushed new commits to the remote branch that you have not yet fetched, Git **aborts the push**, preventing accidental destruction of your teammate's work.

---

### 4.2 Live Coding Challenge: Git DAG Commit History Traversal & Merge-Base Calculator in Strict TypeScript

**Requirements**:
- Model an in-memory Git DAG with Commit nodes, Parent references, and Commit timestamps.
- Implement a type-safe `GitRepositoryDAG` class that can traverse commit history, find the **Lowest Common Ancestor (Merge Base)** between two branches, and detect whether a fast-forward merge is mathematically possible.

```typescript
export interface GitCommitNode {
	readonly sha: string;
	readonly parentShas: readonly string[];
	readonly message: string;
	readonly timestamp: number;
}

export class GitRepositoryDAG {
	private readonly commitStore: Map<string, GitCommitNode> = new Map();
	private readonly branchRefs: Map<string, string> = new Map(); // branchName -> commitSha

	public addCommit(node: GitCommitNode): void {
		this.commitStore.set(node.sha, node);
	}

	public setBranchRef(branchName: string, commitSha: string): void {
		if (!this.commitStore.has(commitSha)) {
			throw new Error(`Cannot point branch '${branchName}' to non-existent commit '${commitSha}'`);
		}
		this.branchRefs.set(branchName, commitSha);
	}

	public getCommit(sha: string): GitCommitNode | undefined {
		return this.commitStore.get(sha);
	}

	/**
	 * Computes all ancestor commit SHAs for a given starting commit using BFS.
	 */
	public getAncestors(startSha: string): Set<string> {
		const ancestors = new Set<string>();
		const queue: string[] = [startSha];

		while (queue.length > 0) {
			const currentSha = queue.shift()!;
			const commit = this.commitStore.get(currentSha);
			if (!commit) continue;

			for (const parentSha of commit.parentShas) {
				if (!ancestors.has(parentSha)) {
					ancestors.add(parentSha);
					queue.push(parentSha);
				}
			}
		}

		return ancestors;
	}

	/**
	 * Finds the Merge Base (Lowest Common Ancestor) between two branch heads.
	 */
	public findMergeBase(branchA: string, branchB: string): string | null {
		const shaA = this.branchRefs.get(branchA);
		const shaB = this.branchRefs.get(branchB);

		if (!shaA || !shaB) return null;
		if (shaA === shaB) return shaA;

		// Set of all commits reachable from Branch A (including shaA)
		const reachableFromA = this.getAncestors(shaA);
		reachableFromA.add(shaA);

		// Traverse backwards from Branch B using BFS; first node found in reachableFromA is the LCA
		const queue: string[] = [shaB];
		const visitedB = new Set<string>([shaB]);

		while (queue.length > 0) {
			const currentSha = queue.shift()!;
			if (reachableFromA.has(currentSha)) {
				return currentSha; // Lowest Common Ancestor found
			}

			const commit = this.commitStore.get(currentSha);
			if (commit) {
				for (const parentSha of commit.parentShas) {
					if (!visitedB.has(parentSha)) {
						visitedB.add(parentSha);
						queue.push(parentSha);
					}
				}
			}
		}

		return null; // No common ancestor (disconnected DAG)
	}

	/**
	 * Determines if branch B can be fast-forward merged into branch A.
	 * True if head of branch A is an ancestor of branch B.
	 */
	public canFastForward(targetBranchA: string, sourceBranchB: string): boolean {
		const shaA = this.branchRefs.get(targetBranchA);
		const shaB = this.branchRefs.get(sourceBranchB);

		if (!shaA || !shaB) return false;
		if (shaA === shaB) return true;

		const ancestorsB = this.getAncestors(shaB);
		return ancestorsB.has(shaA);
	}
}

// ---------------------------------------------------------------------------
// Unit Verification Test Suite
// ---------------------------------------------------------------------------
describe('GitRepositoryDAG Merge Base & Fast-Forward Mechanics', () => {
	let git: GitRepositoryDAG;

	beforeEach(() => {
		git = new GitRepositoryDAG();
		// Commit Graph:
		// C1 -> C2 -> C3 (main)
		//        \-> C4 -> C5 (feature)
		git.addCommit({ sha: 'c1', parentShas: [], message: 'Initial commit', timestamp: 100 });
		git.addCommit({ sha: 'c2', parentShas: ['c1'], message: 'Add core utils', timestamp: 200 });
		git.addCommit({ sha: 'c3', parentShas: ['c2'], message: 'Update main docs', timestamp: 300 });
		git.addCommit({ sha: 'c4', parentShas: ['c2'], message: 'Start feature', timestamp: 250 });
		git.addCommit({ sha: 'c5', parentShas: ['c4'], message: 'Complete feature', timestamp: 350 });

		git.setBranchRef('main', 'c3');
		git.setBranchRef('feature', 'c5');
	});

	test('Correctly identifies C2 as the merge-base between main and feature', () => {
		const mergeBase = git.findMergeBase('main', 'feature');
		expect(mergeBase).toBe('c2');
	});

	test('Correctly determines that main cannot fast-forward to feature because main has diverged (C3)', () => {
		const canFF = git.canFastForward('main', 'feature');
		expect(canFF).toBe(false);
	});

	test('Correctly determines that a new sub-branch off feature CAN be fast-forwarded', () => {
		git.addCommit({ sha: 'c6', parentShas: ['c5'], message: 'Sub-feature patch', timestamp: 400 });
		git.setBranchRef('sub-feature', 'c6');

		const canFF = git.canFastForward('feature', 'sub-feature');
		expect(canFF).toBe(true);
	});
});
```

---

### 4.3 System Design: Enterprise Git Monorepo Workflow & Branch Protection Architecture

```mermaid
graph TD
    subgraph DeveloperWorkstations ["Developer Machines"]
        WT1["Git Worktree 1 (feature/auth)"]
        WT2["Git Worktree 2 (hotfix/payment)"]
        DevLocal["Local Repo (.git shared object store)"]
        WT1 -.-> DevLocal
        WT2 -.-> DevLocal
    end

    subgraph GitHubEnterprise ["GitHub Enterprise Cloud"]
        PR["Pull Request (Ephemeral Feature Branch)"]
        
        subgraph BranchProtections ["Enforced Branch Protection Rules (main)"]
            Check1["Required: Signed GPG Commits"]
            Check2["Required: 2 Senior Code Reviews (CODEOWNERS)"]
            Check3["Required: All CI Matrix Status Checks Green"]
            Check4["Required: Linear History (Squash / Rebase Merge Only)"]
        end

        MainBranch["Protected 'main' Branch (Always Deployable)"]
        
        PR --> BranchProtections
        BranchProtections -->|Auto-Squash & Merge| MainBranch
    end

    subgraph CDPipeline ["Continuous Deployment"]
        Canary["Automated Canary Deployment (10% Traffic)"]
        Production["Production Release (100% Traffic)"]
        MainBranch --> Canary --> Production
    end

    DevLocal -->|Push with --force-with-lease| PR
```

---

### 4.4 Real-World Root Cause Analysis: Disaster Recovery of Force-Pushed Main Branch

#### The Incident Post-Mortem:
- **Symptom**: An automated deployment script misconfiguration ran `git push --force origin temp-branch:main`, overwriting the production `main` branch with an outdated branch and obliterating 48 hours of merged team commits.
- **Triage & Reflog Recovery**:
  1. Identified that local machines of active developers still had the previous `origin/main` commit hashes in their local reference logs.
  2. Ran `git reflog show origin/main` on a team lead's machine to identify the pre-incident commit hash: `f8a91b2`.
  3. Checked GitHub Audit Log / Events API (`GET /repos/:owner/:repo/events`) to verify the exact before/after commit SHAs on the push event.
- **The Fix**:
  1. Temporarily toggled off branch protection on GitHub to allow emergency restoration.
  2. Pushed the validated commit directly to `main` with lease verification:
     ```bash
     git push --force-with-lease=main:temp-branch-sha origin f8a91b2:main
     ```
  3. Re-enabled branch protection with **"Include administrators"** and **"Restrict force pushes"** enabled permanently.
- **Outcome**: 100% of commit history restored within 8 minutes with zero data loss.

---

## 5. Common Anti-Patterns & Interviewer Traps

```bash
# ❌ Anti-Pattern 1: Blind Force Push
git push --force origin feature-branch # TRAP: Overwrites teammates' commits silently!
# FIX: Always use lease verification
git push --force-with-lease origin feature-branch

# ❌ Anti-Pattern 2: git reset --hard to clear unstaged files
git reset --hard # TRAP: Irrevocably destroys uncommitted work not yet saved in git objects.
# FIX: Use git stash to safely save uncommitted work to reflog
git stash save "WIP feature before reset"

# ❌ Anti-Pattern 3: Committing Large Binary Files (Videos, Zip archives)
git add video.mp4 # TRAP: Permanently bloats the .git object database forever for all clones.
# FIX: Use Git LFS (Large File Storage) with .gitattributes pointers.
```

---

## 6. Resume Talking Points (STAR Method)

### 📌 American Express (Enterprise Monorepo Branch Protections & Release Tagging)
- **Situation**: Over 180 engineers contributed to a shared core banking UI repository. Frequent merge conflicts, accidental broken master builds, and unsigned commits were delaying scheduled financial release windows.
- **Task**: Standardize repository governance, institute automated branch protection policies, and enforce linear commit history without sacrificing developer velocity.
- **Action**: Transitioned the organization from GitFlow to Trunk-Based Development with enforced GitHub Branch Protections. Mandated automated squash-and-merge pipelines, GPG commit signing, and `CODEOWNERS` review routing. Introduced Git Worktrees for concurrent multi-branch context switching without re-cloning multi-gigabyte repositories.
- **Result**: Reduced merge conflict resolution time by 85%, eliminated broken master builds completely, and accelerated average PR merge-to-deploy turnaround from 4 days to 45 minutes.

---

## 7. 5-Minute Rapid Refresher (Pre-Interview Cheatsheet)

- **4 Core Git Objects**: **Blob** (file data), **Tree** (directory structure + permissions), **Commit** (tree pointer + parent pointers + metadata), **Annotated Tag** (permanent pointer + GPG signature).
- **Reset Modes**:
  - `--soft`: Moves HEAD; leaves index and working tree untouched.
  - `--mixed` (default): Moves HEAD and un-stages index; leaves working tree untouched.
  - `--hard`: Moves HEAD, resets index, and wipes working tree (dangerous).
- **Merge vs Rebase**:
  - `merge`: Creates merge commit with 2 parents; non-linear, preserves history.
  - `rebase`: Replays commits onto target tip; linear history, changes all commit SHAs.
- **Reflog**: Local chronological journal of every `HEAD` pointer jump; primary tool for recovering lost/deleted commits and branches.
- **`--force-with-lease`**: Atomic Compare-And-Swap push; fails if remote branch has new commits you haven't fetched.
- **Git Worktree**: `git worktree add ../hotfix main` allows checking out multiple branches simultaneously in separate directories sharing the same `.git` object store.
