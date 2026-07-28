package com.genuinemuffinman.mealapp.data.local.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "pantry_items",
    indices = [Index("householdId")]
)
data class PantryItem(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val householdId: String = "default",
    val name: String,
    val quantity: Double,
    val unit: String,
    val location: PantryLocation,  // enum
    val expiryDate: Long?          // epoch millis, nullable
)

enum class PantryLocation { PANTRY, FRIDGE, FREEZER }
