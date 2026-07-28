package com.genuinemuffinman.mealapp.data.local

import androidx.room.ProvidedTypeConverter
import androidx.room.TypeConverter
import kotlinx.serialization.json.Json

@ProvidedTypeConverter
class AppTypeConverters {
    @TypeConverter
    fun fromStringList(value: List<String>): String =
        Json.encodeToString(value)

    @TypeConverter
    fun toStringList(value: String): List<String> =
        Json.decodeFromString(value)

    @TypeConverter
    fun fromLocation(value: PantryLocation): String = value.name

    @TypeConverter
    fun toLocation(value: String): PantryLocation = PantryLocation.valueOf(value)

    @TypeConverter
    fun fromSource(value: ItemSource): String = value.name

    @TypeConverter
    fun toSource(value: String): ItemSource = ItemSource.valueOf(value)

    private val Json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
        explicitNulls = false
    }
}
