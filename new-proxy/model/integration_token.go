package model

import (
	"errors"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"gorm.io/gorm"
)

const ToonflowIntegrationID = "toonflow"

type IntegrationTokenBinding struct {
	Id            int    `json:"id"`
	UserId        int    `json:"user_id" gorm:"not null;uniqueIndex:ux_user_integration_token,priority:1"`
	IntegrationId string `json:"integration_id" gorm:"size:64;not null;uniqueIndex:ux_user_integration_token,priority:2"`
	TokenId       int    `json:"token_id" gorm:"not null;uniqueIndex"`
}

func GetUserIntegrationToken(userId int, integrationId string) (*Token, error) {
	var binding IntegrationTokenBinding
	if err := DB.Where("user_id = ? AND integration_id = ?", userId, integrationId).First(&binding).Error; err != nil {
		return nil, err
	}
	var token Token
	if err := DB.Where("id = ? AND user_id = ?", binding.TokenId, userId).First(&token).Error; err != nil {
		return nil, err
	}
	return &token, nil
}

func EnsureUserIntegrationToken(userId int, integrationId, name, group string) (*Token, error) {
	if userId <= 0 || integrationId == "" || len(integrationId) > 64 || name == "" || group == "" {
		return nil, common.NewMessage("Invalid integration token details")
	}

	var token *Token
	err := DB.Transaction(func(tx *gorm.DB) error {
		var user User
		if err := lockForUpdate(tx).Select("id").First(&user, userId).Error; err != nil {
			return err
		}
		var binding IntegrationTokenBinding
		err := tx.Where("user_id = ? AND integration_id = ?", userId, integrationId).First(&binding).Error
		if err == nil {
			var existing Token
			if err := tx.Where("id = ? AND user_id = ?", binding.TokenId, userId).First(&existing).Error; err == nil {
				if existing.Group != group {
					if cacheErr := invalidateTokenCacheForMutation(existing.Key); cacheErr != nil {
						common.SysLog(common.LogText("failed to invalidate Toonflow integration token cache: %s", cacheErr.Error()))
					}
					if err := tx.Model(&existing).Update("group", group).Error; err != nil {
						return err
					}
					existing.Group = group
				}
				token = &existing
				return nil
			} else if !errors.Is(err, gorm.ErrRecordNotFound) {
				return err
			}
		} else if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		var tokenCount int64
		if err := tx.Model(&Token{}).Where("user_id = ?", userId).Count(&tokenCount).Error; err != nil {
			return err
		}
		if tokenCount >= int64(operation_setting.GetMaxUserTokens()) {
			return common.NewMessage("Maximum number of tokens reached")
		}

		key, err := common.GenerateKey()
		if err != nil {
			return err
		}
		integration := integrationId
		created := &Token{
			UserId: userId, IntegrationId: &integration, Key: key, Status: common.TokenStatusEnabled,
			Name: name, CreatedTime: common.GetTimestamp(), AccessedTime: common.GetTimestamp(),
			ExpiredTime: -1, UnlimitedQuota: true, Group: group,
		}
		if err := tx.Create(created).Error; err != nil {
			return err
		}
		if binding.Id == 0 {
			binding = IntegrationTokenBinding{UserId: userId, IntegrationId: integrationId, TokenId: created.Id}
			if err := tx.Create(&binding).Error; err != nil {
				return err
			}
		} else if err := tx.Model(&binding).Update("token_id", created.Id).Error; err != nil {
			return err
		}
		token = created
		return nil
	})
	if err == nil {
		return token, nil
	}

	// A concurrent request may have committed the unique binding first.
	if existing, lookupErr := GetUserIntegrationToken(userId, integrationId); lookupErr == nil {
		return existing, nil
	}
	return nil, err
}
