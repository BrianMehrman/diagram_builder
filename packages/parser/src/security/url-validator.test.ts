/**
 * URL Validator Tests
 *
 * Tests for repository URL validation and path sanitization
 */

import { describe, it, expect } from 'vitest'
import {
  validateRepositoryUrl,
  validateBranchName,
  parseAllowedGitHosts,
  DEFAULT_ALLOWED_GIT_HOSTS,
  sanitizeFilePath,
} from './url-validator.js'
import path from 'path'
import os from 'os'

describe('URL Validator', () => {
  describe('validateRepositoryUrl', () => {
    it('should accept valid GitHub HTTPS URLs', () => {
      const result = validateRepositoryUrl('https://github.com/user/repo.git')

      expect(result.isValid).toBe(true)
      expect(result.sanitizedUrl).toBe('https://github.com/user/repo.git')
      expect(result.error).toBeUndefined()
    })

    it('should accept valid GitLab URLs', () => {
      const result = validateRepositoryUrl('https://gitlab.com/user/repo.git')

      expect(result.isValid).toBe(true)
      expect(result.sanitizedUrl).toBe('https://gitlab.com/user/repo.git')
    })

    it('should accept valid Bitbucket URLs', () => {
      const result = validateRepositoryUrl('https://bitbucket.org/user/repo.git')

      expect(result.isValid).toBe(true)
      expect(result.sanitizedUrl).toBe('https://bitbucket.org/user/repo.git')
    })

    it('should reject git:// and http:// URLs', () => {
      expect(validateRepositoryUrl('git://github.com/user/repo.git').isValid).toBe(false)
      const http = validateRepositoryUrl('http://github.com/user/repo.git')
      expect(http.isValid).toBe(false)
      expect(http.error).toContain('Only https')
    })

    it('should reject SSH URLs in both forms', () => {
      expect(validateRepositoryUrl('ssh://git@github.com/user/repo.git').isValid).toBe(false)
      expect(validateRepositoryUrl('git@github.com:user/repo.git').isValid).toBe(false)
    })

    it('should reject embedded credentials', () => {
      for (const url of [
        'https://username:password@github.com/user/repo.git',
        'https://token@github.com/user/repo.git',
        'https://github.com@evil.example/user/repo.git',
      ]) {
        const result = validateRepositoryUrl(url)
        expect(result.isValid, url).toBe(false)
      }
    })

    it('should reject localhost URLs', () => {
      const result = validateRepositoryUrl('https://localhost/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Blocked host')
    })

    it('should reject 127.0.0.1 URLs', () => {
      const result = validateRepositoryUrl('https://127.0.0.1/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Blocked host')
    })

    it('should reject AWS metadata endpoint', () => {
      const result = validateRepositoryUrl('https://169.254.169.254/latest/meta-data/')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Blocked')
    })

    it('should reject private IP addresses (10.x.x.x)', () => {
      const result = validateRepositoryUrl('https://10.0.0.1/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('private IP')
    })

    it('should reject private IP addresses (192.168.x.x)', () => {
      const result = validateRepositoryUrl('https://192.168.1.1/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('private IP')
    })

    it('should reject private IP addresses (172.16-31.x.x)', () => {
      const result = validateRepositoryUrl('https://172.16.0.1/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('private IP')
    })

    it('should reject non-whitelisted hosts', () => {
      const result = validateRepositoryUrl('https://malicious-site.com/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('not allowed')
    })

    it('should reject invalid protocols', () => {
      const result = validateRepositoryUrl('ftp://github.com/user/repo.git')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Invalid protocol')
    })

    it('should reject file:// URLs', () => {
      const result = validateRepositoryUrl('file:///tmp/repo')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Invalid protocol')
    })

    it('should reject malformed URLs', () => {
      const result = validateRepositoryUrl('not-a-valid-url')

      expect(result.isValid).toBe(false)
      expect(result.error).toContain('Invalid URL format')
    })

    it('should accept the default port but not other ports', () => {
      expect(validateRepositoryUrl('https://github.com:443/user/repo.git').isValid).toBe(true)
      expect(validateRepositoryUrl('https://github.com:8443/user/repo.git').isValid).toBe(false)
    })

    it('should match hosts exactly, never by suffix or prefix', () => {
      for (const url of [
        'https://evilgithub.com/user/repo.git',
        'https://github.com.evil.io/user/repo.git',
        'https://notgithub.com/user/repo.git',
        'https://api.github.com/user/repo.git',
        'https://github.com.evil.io:443/user/repo.git',
      ]) {
        const result = validateRepositoryUrl(url)
        expect(result.isValid, url).toBe(false)
        expect(result.error).toContain('not allowed')
      }
    })

    it('should treat upper case and a trailing dot as the same host', () => {
      expect(validateRepositoryUrl('https://GitHub.COM/user/repo.git').isValid).toBe(true)
      expect(validateRepositoryUrl('https://github.com./user/repo.git').isValid).toBe(true)
    })

    it('should reject odd URL forms that parse differently elsewhere', () => {
      for (const url of [
        'https://github.com\\@evil.example/user/repo.git',
        ' https://github.com/user/repo.git',
        'https://github.com/user/repo.git\n',
        'https://git\thub.com/user/repo.git',
        'https:\\\\github.com\\user\\repo.git',
      ]) {
        expect(validateRepositoryUrl(url).isValid, JSON.stringify(url)).toBe(false)
      }
    })

    it('should reject IPv6 loopback and unique-local hosts', () => {
      expect(validateRepositoryUrl('https://[::1]/repo.git').isValid).toBe(false)
      expect(validateRepositoryUrl('https://[fd00::1]/repo.git').isValid).toBe(false)
    })

    it('should allow a self-hosted server listed in the configuration', () => {
      const allowedHosts = parseAllowedGitHosts('git.example.com, git.example.com:8443')
      expect(
        validateRepositoryUrl('https://git.example.com/a/b.git', { allowedHosts }).isValid
      ).toBe(true)
      expect(
        validateRepositoryUrl('https://git.example.com:8443/a/b.git', { allowedHosts }).isValid
      ).toBe(true)
      // listing a host replaces the defaults
      expect(validateRepositoryUrl('https://github.com/a/b.git', { allowedHosts }).isValid).toBe(
        false
      )
      // and still matches exactly
      expect(
        validateRepositoryUrl('https://x.git.example.com/a/b.git', { allowedHosts }).isValid
      ).toBe(false)
    })

    it('should never allow loopback or private addresses, even when listed', () => {
      const allowedHosts = ['127.0.0.1', '10.0.0.5', 'localhost']
      for (const host of allowedHosts) {
        expect(validateRepositoryUrl(`https://${host}/a/b.git`, { allowedHosts }).isValid).toBe(
          false
        )
      }
    })

    it('should handle URLs with paths', () => {
      const result = validateRepositoryUrl('https://github.com/org/team/repo.git')

      expect(result.isValid).toBe(true)
    })
  })

  describe('parseAllowedGitHosts', () => {
    it('falls back to the defaults when empty or missing', () => {
      expect(parseAllowedGitHosts(undefined)).toEqual([...DEFAULT_ALLOWED_GIT_HOSTS])
      expect(parseAllowedGitHosts(' , ')).toEqual([...DEFAULT_ALLOWED_GIT_HOSTS])
      expect(DEFAULT_ALLOWED_GIT_HOSTS).toEqual(['github.com', 'gitlab.com', 'bitbucket.org'])
    })
  })

  describe('validateBranchName', () => {
    it('accepts ordinary branch names', () => {
      for (const name of ['main', 'feature/x-1', 'release_1.2', 'v1.0.0']) {
        expect(validateBranchName(name), name).toBeNull()
      }
    })

    it('rejects names git would read as options or refuse', () => {
      for (const name of ['--upload-pack=touch /tmp/x', '-b', '', 'a b', 'a..b', 'a:b', 'a\nb']) {
        expect(validateBranchName(name), JSON.stringify(name)).not.toBeNull()
      }
    })
  })

  describe('sanitizeFilePath', () => {
    const baseDir = path.join(os.tmpdir(), 'test-base')

    it('should allow valid relative paths', () => {
      const result = sanitizeFilePath('subdir/file.txt', baseDir)

      expect(result).not.toBeNull()
      expect(result).toContain('subdir')
      expect(result).toContain('file.txt')
    })

    it('should allow valid absolute paths within base dir', () => {
      const safePath = path.join(baseDir, 'safe', 'file.txt')
      const result = sanitizeFilePath(safePath, baseDir)

      expect(result).not.toBeNull()
      expect(result).toBe(path.normalize(safePath))
    })

    it('should block path traversal with ..', () => {
      const result = sanitizeFilePath('../../../etc/passwd', baseDir)

      expect(result).toBeNull()
    })

    it('should block path traversal in middle of path', () => {
      const result = sanitizeFilePath('subdir/../../etc/passwd', baseDir)

      expect(result).toBeNull()
    })

    it('should block absolute paths outside base dir', () => {
      const result = sanitizeFilePath('/etc/passwd', baseDir)

      expect(result).toBeNull()
    })

    it('should normalize paths with redundant separators', () => {
      const result = sanitizeFilePath('subdir//file.txt', baseDir)

      expect(result).not.toBeNull()
      expect(result).toContain('subdir')
      expect(result).toContain('file.txt')
    })

    it('should handle empty strings safely', () => {
      const result = sanitizeFilePath('', baseDir)

      // Empty string resolves to base dir, which is valid
      expect(result).not.toBeNull()
    })

    it('should handle current directory references', () => {
      const result = sanitizeFilePath('./file.txt', baseDir)

      expect(result).not.toBeNull()
      expect(result).toContain('file.txt')
    })

    it('should block symlink-like paths', () => {
      const result = sanitizeFilePath('subdir/../../../etc/passwd', baseDir)

      expect(result).toBeNull()
    })

    it('should allow deeply nested valid paths', () => {
      const result = sanitizeFilePath('a/b/c/d/e/file.txt', baseDir)

      expect(result).not.toBeNull()
      expect(result).toContain('a')
      expect(result).toContain('file.txt')
    })
  })
})
