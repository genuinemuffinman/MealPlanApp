package com.genuinemuffinman.mealapp.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "recipes")
data class Recipe(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val instructionsJson: String,      // JSON string: List<String> (steps)
    val prepTime: Int?,                // minutes
    val cookTime: Int?,                // minutes
    val servings: Int?,
    val dietaryTagsJson: String?,      // JSON string: List<String>
    val createdAt: Long,
    val updatedAt: Long
)
