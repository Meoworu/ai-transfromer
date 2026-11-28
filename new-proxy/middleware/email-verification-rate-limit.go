package middleware

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"

	"github.com/QuantumNous/new-api/common"

	"github.com/gin-gonic/gin"
)

const (
	EmailVerificationRateLimitMark           = "EV"
	EmailVerificationMaxRequests             = 2  // 30秒内最多2次
	EmailVerificationDuration                = 30 // 30秒时间窗口
	SignupEmailVerificationSourceMaxRequests = 20
)

// SignupEmailVerificationSourceRateLimit caps aggregate verification requests
// from one caller while the strict recipient limit remains independent.
func SignupEmailVerificationSourceRateLimit() gin.HandlerFunc {
	return rateLimitFactory(SignupEmailVerificationSourceMaxRequests, EmailVerificationDuration, "EV-IP")
}

func redisEmailVerificationRateLimiter(c *gin.Context, key string) {
	allowed, _, ttlSeconds, err := redisFixedWindowTake(
		c.Request.Context(),
		key,
		EmailVerificationMaxRequests,
		EmailVerificationDuration,
	)
	if err != nil {
		memoryEmailVerificationRateLimiter(c, key)
		return
	}
	if allowed {
		c.Next()
		return
	}

	waitSeconds := int64(EmailVerificationDuration)
	if ttlSeconds > 0 {
		waitSeconds = ttlSeconds
	}

	common.ApiErrorStatus(c, http.StatusTooManyRequests, common.NewMessage("Please wait {{seconds}} seconds before requesting another verification code.", map[string]any{"seconds": waitSeconds}))
	c.Abort()
}

func memoryEmailVerificationRateLimiter(c *gin.Context, key string) {
	if !inMemoryRateLimiter.Request(key, EmailVerificationMaxRequests, EmailVerificationDuration) {
		common.ApiErrorStatus(c, http.StatusTooManyRequests, common.NewMessage("Please wait before requesting another verification code."))
		c.Abort()
		return
	}

	c.Next()
}

func signupEmailVerificationRateLimitKey(c *gin.Context) string {
	email := strings.ToLower(strings.TrimSpace(c.Query("email")))
	if email == "" {
		return redisIPRateLimitKey(EmailVerificationRateLimitMark, c.ClientIP())
	}
	digest := sha256.Sum256([]byte(email))
	return redisRateLimitNamespace + ":email:" + EmailVerificationRateLimitMark + ":" + hex.EncodeToString(digest[:])
}

func EmailVerificationRateLimit() gin.HandlerFunc {
	return emailVerificationRateLimit(func(c *gin.Context) string {
		return redisIPRateLimitKey(EmailVerificationRateLimitMark, c.ClientIP())
	})
}

func SignupEmailVerificationRateLimit() gin.HandlerFunc {
	return emailVerificationRateLimit(signupEmailVerificationRateLimitKey)
}

func emailVerificationRateLimit(keyForRequest func(*gin.Context) string) gin.HandlerFunc {
	// Keep the fallback ready before requests arrive so a concurrent Redis
	// outage cannot race the in-memory limiter's first initialization.
	inMemoryRateLimiter.Init(common.RateLimitKeyExpirationDuration)
	return func(c *gin.Context) {
		key := keyForRequest(c)
		if common.RedisEnabled {
			redisEmailVerificationRateLimiter(c, key)
		} else {
			memoryEmailVerificationRateLimiter(c, key)
		}
	}
}
