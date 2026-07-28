package com.genuinemuffinman.mealapp.data.local.entity

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "meal_plan_entries",
    foreignKeys = [
        ForeignKey(
            entity = com.genuinemuffinman.mealapp.data.local.entity.Recipe::class,
            parentColumns = ["id"],
            childColumns = ["recipeId"],
            onDelete = ForeignKey.SET_NULL
        ),
        ForeignKey(
            entity = MealPlanWeek::class,
            parentColumns = ["id"],
            childColumns = ["weekId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("recipeId"), Index("weekId"), Index(value = ["weekId", "day", "mealSlot"], unique = true)]
)
data class MealPlanEntry(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val householdId: String = "default",
    val weekId: Long,
    val day: Int,          // 1=Monday ... 7=Sunday
    val mealSlot: String,  // "breakfast", "lunch", "dinner", etc.
    val recipeId: Long?    // nullable so delete-on-cascade doesn't blow up referenced recipes
)
